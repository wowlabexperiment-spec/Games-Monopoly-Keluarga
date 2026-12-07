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
  Dices,
  ShieldAlert,
  Banknote,
  ScrollText,
  Star,
  Skull,
  KeyRound,
  Send,
  Lock,
  Users,
} from 'lucide-react';

interface PlayerSidebarProps {
  players: Player[];
  currentPlayerIndex: number;
  properties: Record<number, PropertyState>;
  logs: GameLogEntry[];
  isAnimatingTurn: boolean;
  canRoll: boolean;
  doublesCount: number;
  placingTrapType: TrapType | null;
  isOnlineMode: boolean;
  localPlayerId: number | null;
  onRollDice: () => void;
  onPayJailFine: () => void;
  onStartPlaceTrap: (trapType: TrapType) => void;
  onThrowProp: (
    fromPlayerId: number,
    toPlayerId: number,
    prop: ThrowablePropType,
    originElement: HTMLElement | null
  ) => void;
}

type SidebarTab = 'players' | 'throw' | 'logs';

export const PlayerSidebar: React.FC<PlayerSidebarProps> = ({
  players,
  currentPlayerIndex,
  properties,
  logs,
  isAnimatingTurn,
  canRoll,
  doublesCount,
  placingTrapType,
  isOnlineMode,
  localPlayerId,
  onRollDice,
  onPayJailFine,
  onStartPlaceTrap,
  onThrowProp,
}) => {
  const currentPlayer = players[currentPlayerIndex];
  const activePlayers = players.filter((p) => !p.bankrupt);
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>('players');

  const isLocalTurn =
    !isOnlineMode ||
    (currentPlayer !== undefined &&
      localPlayerId !== null &&
      currentPlayer.id === localPlayerId);

  const [throwerId, setThrowerId] = useState<number>(
    isOnlineMode && localPlayerId ? localPlayerId : currentPlayer?.id ?? 1
  );
  const [targetId, setTargetId] = useState<number>(
    activePlayers.find((p) => p.id !== throwerId)?.id ?? activePlayers[0]?.id ?? 1
  );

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
        const nextOther = activePlayers.find((p) => p.id !== currentPlayer.id);
        if (nextOther) setTargetId(nextOther.id);
      }
    }
  }, [currentPlayer?.id, isOnlineMode, localPlayerId]);

  const getOwnedTiles = (playerId: number) =>
    BOARD_TILES.filter((t) => properties[t.id]?.ownerId === playerId);

  const handleSelectThrower = (id: number) => {
    if (isOnlineMode) return;
    setThrowerId(id);
    if (targetId === id) {
      const other = activePlayers.find((p) => p.id !== id);
      if (other) setTargetId(other.id);
    }
  };

  return (
    <div className="flex flex-col gap-2.5 w-full h-full min-h-0 overflow-hidden">
      {/* Turn Action Control Card (pinned top) */}
      {currentPlayer && !currentPlayer.bankrupt && (
        <div className="cartoon-box bg-white rounded-2xl p-3 shrink-0">
          <div className="flex items-center justify-between gap-2 pb-2 border-b-2 border-[#F3E6D0]">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="w-3.5 h-3.5 rounded-full border-2 border-[#2B2118] shrink-0"
                style={{ backgroundColor: currentPlayer.color }}
              />
              <div className="min-w-0">
                <div className="text-[10px] font-bold text-[#7A6652] uppercase tracking-wider leading-none">
                  Giliran Jalan
                </div>
                <h2 className="font-display text-base font-bold text-[#2B2118] truncate leading-tight">
                  {currentPlayer.name}
                  {isOnlineMode && currentPlayer.id === localPlayerId && ' (Kamu)'}
                </h2>
              </div>
            </div>

            {doublesCount > 0 && (
              <span className="text-[11px] font-extrabold text-orange-600 whitespace-nowrap">
                Kembar {doublesCount}x!
              </span>
            )}
          </div>

          {!isLocalTurn ? (
            <div className="mt-2.5 p-2.5 rounded-xl bg-amber-50 border-2 border-[#2B2118] flex items-center gap-2 text-xs font-bold text-[#2B2118]">
              <Lock className="w-4 h-4 text-orange-600 shrink-0" />
              <span>Giliran {currentPlayer.name} sedang jalan...</span>
            </div>
          ) : (
            <>
              {currentPlayer.inJail && canRoll && (
                <div className="mt-2.5 p-2 rounded-xl bg-slate-100 border-2 border-slate-300 text-[11px] text-slate-800 space-y-1.5">
                  <div className="font-bold">
                    Cuci Piring ({currentPlayer.jailTurns + 1}/3)
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      disabled={currentPlayer.money < 50000 || isAnimatingTurn}
                      onClick={onPayJailFine}
                      className="cartoon-btn flex-1 py-1.5 px-2.5 rounded-xl bg-amber-400 hover:bg-amber-500 disabled:bg-slate-200 disabled:text-slate-400 text-[#2B2118] text-[11px] font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>Denda 50rb</span>
                    </button>
                    <button
                      type="button"
                      disabled={isAnimatingTurn}
                      onClick={onRollDice}
                      className="cartoon-btn flex-1 py-1.5 px-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 disabled:bg-slate-300 text-white text-[11px] font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <Dices className="w-3.5 h-3.5" />
                      <span>Coba Kembar</span>
                    </button>
                  </div>
                </div>
              )}

              {(!currentPlayer.inJail || !canRoll) && (
                <div className="mt-2.5">
                  {canRoll ? (
                    <button
                      type="button"
                      disabled={isAnimatingTurn || Boolean(placingTrapType)}
                      onClick={onRollDice}
                      className="cartoon-btn w-full py-2.5 px-4 rounded-xl bg-orange-500 hover:bg-orange-600 disabled:bg-slate-300 disabled:text-slate-500 text-white font-display text-base font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <Dices className="w-5 h-5" />
                      <span>
                        {isAnimatingTurn ? 'Sedang Melangkah...' : 'Kocok Dadu'}
                      </span>
                    </button>
                  ) : (
                    <div className="py-2 text-center text-xs font-bold text-[#6B5847] bg-[#FFF8EB] rounded-xl border border-[#EADBC4]">
                      Menyelesaikan langkah & menyerahkan dadu...
                    </div>
                  )}
                </div>
              )}

              {/* Compact Pasang Perangkap Bar */}
              <div className="mt-2.5 pt-2 border-t-2 border-[#F3E6D0]">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[11px] font-bold text-[#5C4B3B] inline-flex items-center gap-1">
                    <ShieldAlert className="w-3.5 h-3.5 text-rose-600" />
                    <span>Perangkap ({currentPlayer.traps.length}/2)</span>
                  </span>
                </div>

                {currentPlayer.traps.length === 0 ? (
                  <div className="text-[10px] text-[#7A6652]">
                    Tas kosong — beli di Toko Kelontong.
                  </div>
                ) : (
                  <div className="flex gap-1.5">
                    {currentPlayer.traps.map((tType, idx) => {
                      const meta = TRAP_CATALOG[tType];
                      const isPlacing = placingTrapType === tType;
                      return (
                        <button
                          key={`${tType}-${idx}`}
                          type="button"
                          disabled={isAnimatingTurn || !canRoll}
                          onClick={() => onStartPlaceTrap(tType)}
                          className={`cartoon-btn flex-1 py-1 px-2 rounded-xl text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                            isPlacing
                              ? 'bg-amber-300 text-[#2B2118]'
                              : 'bg-[#FFF8EB] hover:bg-amber-100 text-[#2B2118]'
                          }`}
                        >
                          <div
                            className="w-5 h-5 rounded-full border border-[#2B2118] flex items-center justify-center overflow-hidden shrink-0"
                            style={{ backgroundColor: meta.badgeBg }}
                          >
                            <SpriteAnimator
                              src={meta.spriteUrl}
                              alt={meta.name}
                              aspectRatio={tType === 'petasan' ? '300 / 396' : '1 / 1'}
                              animate={false}
                              className="h-full"
                            />
                          </div>
                          <span className="truncate">{meta.shortName}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* Tabbed Lower Panel (Players | Throw Props | Logs) — fits inside 100dvh */}
      <div className="cartoon-box bg-white rounded-2xl flex-1 min-h-0 flex flex-col overflow-hidden">
        <div className="grid grid-cols-3 gap-1 p-1.5 bg-[#FFF4E0] border-b-2 border-[#2B2118] shrink-0">
          <button
            type="button"
            onClick={() => setSidebarTab('players')}
            className={`py-1.5 px-2 rounded-lg text-xs font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer ${
              sidebarTab === 'players'
                ? 'bg-white text-[#2B2118] shadow-sm border border-[#2B2118]'
                : 'text-[#5C4B3B] hover:bg-white/60'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Pemain</span>
          </button>

          <button
            type="button"
            onClick={() => setSidebarTab('throw')}
            className={`py-1.5 px-2 rounded-lg text-xs font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer ${
              sidebarTab === 'throw'
                ? 'bg-orange-500 text-white shadow-sm border border-[#2B2118]'
                : 'text-[#5C4B3B] hover:bg-white/60'
            }`}
          >
            <Send className="w-3.5 h-3.5" />
            <span>Lempar</span>
          </button>

          <button
            type="button"
            onClick={() => setSidebarTab('logs')}
            className={`py-1.5 px-2 rounded-lg text-xs font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer ${
              sidebarTab === 'logs'
                ? 'bg-sky-600 text-white shadow-sm border border-[#2B2118]'
                : 'text-[#5C4B3B] hover:bg-white/60'
            }`}
          >
            <ScrollText className="w-3.5 h-3.5" />
            <span>Log</span>
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2.5">
          {sidebarTab === 'players' && (
            <>
              {players.map((player, idx) => {
                const isActive = idx === currentPlayerIndex && !player.bankrupt;
                const isMe = isOnlineMode && localPlayerId === player.id;
                const charMeta =
                  CHARACTER_LIST.find((c) => c.id === player.character) ||
                  CHARACTER_LIST[0];
                const ownedTiles = getOwnedTiles(player.id);

                return (
                  <div
                    key={player.id}
                    className={`rounded-xl p-2.5 transition-all ${
                      player.bankrupt
                        ? 'bg-slate-200/80 border border-slate-400 opacity-65'
                        : isActive
                        ? 'bg-[#FFF9E6] border-2 border-[#2B2118] ring-2 ring-orange-300'
                        : 'bg-[#FFFDF9] border border-[#DFD0B8]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div
                        className="w-10 h-10 rounded-full bg-amber-50/70 flex items-center justify-center p-0.5 shrink-0"
                        style={{
                          border: `2.5px solid ${player.bankrupt ? '#94A3B8' : player.color}`,
                        }}
                      >
                        <SpriteAnimator
                          src={charMeta.spriteUrl}
                          alt={player.name}
                          aspectRatio={charMeta.aspectRatio}
                          animate={player.isWalking}
                          className="h-full"
                          fallbackLabel={player.name}
                        />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-display font-bold text-sm text-[#2B2118] truncate">
                            {player.name}
                            {isMe && ' (Kamu)'}
                          </span>
                          {player.bankrupt ? (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-rose-700">
                              <Skull className="w-3 h-3" /> Gugur
                            </span>
                          ) : (
                            <span className="text-xs font-extrabold text-emerald-700 tabular-nums inline-flex items-center gap-1">
                              <Banknote className="w-3.5 h-3.5" />
                              {formatRupiah(player.money)}
                            </span>
                          )}
                        </div>

                        <div className="text-[10px] text-[#5C4B3B] flex flex-wrap gap-x-1.5">
                          <span>Aset: {ownedTiles.length}</span>
                          <span>·</span>
                          <span>Perangkap: {player.traps.length}/2</span>
                          {player.inJail && (
                            <span className="font-bold text-slate-700">· Cuci Piring</span>
                          )}
                          {player.skipTurns > 0 && (
                            <span className="font-bold text-amber-700">· Kena Lem</span>
                          )}
                          {player.scoldedRounds > 0 && (
                            <span className="font-bold text-rose-700">· Kena Omelan</span>
                          )}
                        </div>
                      </div>
                    </div>

                    {ownedTiles.length > 0 && !player.bankrupt && (
                      <div className="mt-1.5 pt-1.5 border-t border-[#EFE2CC] flex flex-wrap gap-1">
                        {ownedTiles.map((tile) => {
                          const lvl = properties[tile.id]?.level || 1;
                          return (
                            <span
                              key={tile.id}
                              className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded border border-[#2B2118]/25 bg-white"
                            >
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: tile.colorHex || '#F97316' }}
                              />
                              <span className="truncate max-w-[85px]">{tile.shortName}</span>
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
            </>
          )}

          {sidebarTab === 'throw' && activePlayers.length >= 2 && (
            <div className="space-y-2.5">
              <div className="text-xs text-[#5C4B3B]">
                Saling lempar properti lucu ke pemain lain kapan saja!
              </div>

              {!isOnlineMode && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[11px] font-bold text-[#6B5847] w-11 shrink-0">
                    Dari:
                  </span>
                  {activePlayers.map((p) => (
                    <button
                      key={`from-${p.id}`}
                      type="button"
                      onClick={() => handleSelectThrower(p.id)}
                      className={`px-2 py-1 rounded-lg text-[11px] font-bold border inline-flex items-center gap-1 cursor-pointer ${
                        throwerId === p.id
                          ? 'bg-[#2B2118] text-white border-[#2B2118]'
                          : 'bg-[#FFF8EB] text-[#2B2118] border-[#D8C7AE]'
                      }`}
                    >
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: p.color }}
                      />
                      <span className="truncate max-w-[70px]">{p.name}</span>
                    </button>
                  ))}
                </div>
              )}

              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[11px] font-bold text-[#6B5847] w-11 shrink-0">
                  Target:
                </span>
                {activePlayers
                  .filter((p) => p.id !== throwerId)
                  .map((p) => (
                    <button
                      key={`to-${p.id}`}
                      type="button"
                      onClick={() => setTargetId(p.id)}
                      className={`px-2 py-1 rounded-lg text-[11px] font-bold border inline-flex items-center gap-1 cursor-pointer ${
                        targetId === p.id
                          ? 'bg-orange-500 text-white border-[#2B2118]'
                          : 'bg-[#FFF8EB] text-[#2B2118] border-[#D8C7AE]'
                      }`}
                    >
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: p.color }}
                      />
                      <span className="truncate max-w-[70px]">{p.name}</span>
                    </button>
                  ))}
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                {THROW_PROPS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={(e) =>
                      onThrowProp(throwerId, targetId, item.id, e.currentTarget)
                    }
                    className={`cartoon-btn ${item.bgClass} rounded-xl py-2.5 px-2 flex flex-col items-center justify-center gap-1 cursor-pointer`}
                  >
                    <PropCartoonIcon prop={item.id} className="w-8 h-8" />
                    <span className="text-xs font-extrabold text-[#2B2118]">
                      Lempar {item.name}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {sidebarTab === 'logs' && (
            <div className="space-y-1.5">
              {logs.length === 0 ? (
                <div className="text-xs text-[#7A6652] py-4 text-center">
                  Permainan baru dimulai!
                </div>
              ) : (
                logs.map((entry) => (
                  <div
                    key={entry.id}
                    className={`text-xs leading-snug px-2.5 py-1.5 rounded-lg border ${
                      entry.tone === 'good'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                        : entry.tone === 'bad'
                        ? 'bg-rose-50 border-rose-200 text-rose-950'
                        : entry.tone === 'trap'
                        ? 'bg-amber-50 border-amber-300 text-amber-950'
                        : entry.tone === 'win'
                        ? 'bg-yellow-100 border-yellow-400 text-yellow-950 font-bold'
                        : 'bg-[#FFFDF8] border-[#EFE2CC] text-[#3E3125]'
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
      </div>
    </div>
  );
};

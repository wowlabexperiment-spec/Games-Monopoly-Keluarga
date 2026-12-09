import React, { useEffect, useState } from 'react';
import { BOARD_TILES, CHARACTER_LIST, TRAP_CATALOG } from '../data/gameData';
import {
  ChatMessage,
  Player,
  PropertyState,
  TrapType,
} from '../types/game';
import { formatRupiah } from '../utils/format';
import { PaperCutout } from './PaperCutout';
import { LiveChatPanel } from './LiveChatPanel';
import {
  X,
  Users,
  BookOpen,
  MessageCircle,
  ShieldAlert,
  Star,
  Banknote,
  Skull,
  Maximize2,
  Minimize2,
  Volume2,
  VolumeX,
  Home,
  Wifi,
} from 'lucide-react';

export type GameMenuTab = 'traps' | 'chat' | 'players' | 'guide';

interface GameMenuModalProps {
  open: boolean;
  initialTab: GameMenuTab;
  players: Player[];
  currentPlayerIndex: number;
  properties: Record<number, PropertyState>;
  chatMessages: ChatMessage[];
  unreadChatCount: number;
  turnCount: number;
  roomCode: string;
  isOnlineMode: boolean;
  localPlayerId: number | null;
  isLocalTurn: boolean;
  isAnimatingTurn: boolean;
  canRoll: boolean;
  placingTrapType: TrapType | null;
  muted: boolean;
  isFullscreen: boolean;
  supportsFullscreen: boolean;
  onClose: () => void;
  onTabChange: (tab: GameMenuTab) => void;
  onStartPlaceTrap: (trapType: TrapType) => void;
  onSendChat: (senderId: number, text: string) => void;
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
  chatMessages,
  unreadChatCount,
  turnCount,
  roomCode,
  isOnlineMode,
  localPlayerId,
  isLocalTurn,
  isAnimatingTurn,
  canRoll,
  placingTrapType,
  muted,
  isFullscreen,
  supportsFullscreen,
  onClose,
  onTabChange,
  onStartPlaceTrap,
  onSendChat,
  onToggleMute,
  onToggleFullscreen,
  onReturnToLobby,
}) => {
  const [activeTab, setActiveTab] = useState<GameMenuTab>(initialTab);
  const currentPlayer = players[currentPlayerIndex];

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
    }
  }, [open, initialTab]);

  if (!open) return null;

  const selectTab = (tab: GameMenuTab) => {
    setActiveTab(tab);
    onTabChange(tab);
  };

  const getOwnedTiles = (playerId: number) =>
    BOARD_TILES.filter((t) => properties[t.id]?.ownerId === playerId);

  return (
    <div className="absolute inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-[2cqw]">
      <div className="cartoon-box bg-[#FFFDF7] w-[min(78cqw,740px)] h-[88cqh] rounded-[1.8cqw] flex flex-col overflow-hidden text-[#2B2118]">
        {/* Header */}
        <div className="px-[1.8cqw] py-[1.2cqh] border-b border-[#EFE2CC] bg-white flex items-center justify-between gap-[1cqw] shrink-0">
          <div className="flex items-center gap-[1cqw] min-w-0">
            <h3
              className="font-display font-bold truncate"
              style={{ fontSize: 'clamp(12px, 1.55cqw, 20px)' }}
            >
              Menu Permainan
            </h3>
            <span
              className="text-[#6B5847] font-bold hidden sm:inline-flex items-center gap-[0.5cqw]"
              style={{ fontSize: 'clamp(9px, 1.05cqw, 13px)' }}
            >
              <span>Putaran {turnCount}</span>
              {isOnlineMode && (
                <>
                  <span>·</span>
                  <span className="inline-flex items-center gap-[0.3cqw] text-sky-700">
                    <Wifi className="w-[1.1cqw] h-[1.1cqw]" />
                    Room {roomCode}
                  </span>
                </>
              )}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup menu"
            className="p-[0.5cqw] rounded-[0.7cqw] hover:bg-amber-100 cursor-pointer shrink-0"
          >
            <X className="w-[1.6cqw] h-[1.6cqw] min-w-[16px] min-h-[16px]" />
          </button>
        </div>

        {/* Navigation Tabs (4 Core Sections) */}
        <div className="px-[1.2cqw] py-[0.9cqh] bg-[#FFF8EB] border-b border-[#EFE2CC] grid grid-cols-4 gap-[0.7cqw] shrink-0">

          <button
            type="button"
            onClick={() => selectTab('traps')}
            className={`relative py-[0.8cqh] px-[0.4cqw] rounded-[0.8cqw] font-extrabold flex flex-col items-center justify-center gap-[0.35cqh] cursor-pointer transition-colors ${
              activeTab === 'traps'
                ? 'bg-rose-500 text-white shadow-sm'
                : 'bg-white text-[#5C4B3B] hover:bg-amber-100'
            }`}
            style={{ fontSize: 'clamp(8px, 1cqw, 13px)' }}
          >
            <ShieldAlert className="w-[1.35cqw] h-[1.35cqw] min-w-[13px] min-h-[13px]" />
            <span className="truncate max-w-full">
              Perangkap ({currentPlayer?.traps.length || 0})
            </span>
          </button>

          <button
            type="button"
            onClick={() => selectTab('chat')}
            className={`relative py-[0.8cqh] px-[0.4cqw] rounded-[0.8cqw] font-extrabold flex flex-col items-center justify-center gap-[0.35cqh] cursor-pointer transition-colors ${
              activeTab === 'chat'
                ? 'bg-sky-600 text-white shadow-sm'
                : 'bg-white text-[#5C4B3B] hover:bg-amber-100'
            }`}
            style={{ fontSize: 'clamp(8px, 1cqw, 13px)' }}
          >
            <MessageCircle className="w-[1.35cqw] h-[1.35cqw] min-w-[13px] min-h-[13px]" />
            <span className="truncate max-w-full">Live Chat</span>
            {unreadChatCount > 0 && activeTab !== 'chat' && (
              <span className="absolute top-[0.4cqh] right-[0.5cqw] w-[0.7cqw] h-[0.7cqw] min-w-[7px] min-h-[7px] rounded-full bg-rose-600 border border-white" />
            )}
          </button>

          <button
            type="button"
            onClick={() => selectTab('players')}
            className={`py-[0.8cqh] px-[0.4cqw] rounded-[0.8cqw] font-extrabold flex flex-col items-center justify-center gap-[0.35cqh] cursor-pointer transition-colors ${
              activeTab === 'players'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'bg-white text-[#5C4B3B] hover:bg-amber-100'
            }`}
            style={{ fontSize: 'clamp(8px, 1cqw, 13px)' }}
          >
            <Users className="w-[1.35cqw] h-[1.35cqw] min-w-[13px] min-h-[13px]" />
            <span className="truncate max-w-full">Pemain</span>
          </button>

          <button
            type="button"
            onClick={() => selectTab('guide')}
            className={`py-[0.8cqh] px-[0.4cqw] rounded-[0.8cqw] font-extrabold flex flex-col items-center justify-center gap-[0.35cqh] cursor-pointer transition-colors ${
              activeTab === 'guide'
                ? 'bg-amber-500 text-white shadow-sm'
                : 'bg-white text-[#5C4B3B] hover:bg-amber-100'
            }`}
            style={{ fontSize: 'clamp(8px, 1cqw, 13px)' }}
          >
            <BookOpen className="w-[1.35cqw] h-[1.35cqw] min-w-[13px] min-h-[13px]" />
            <span className="truncate max-w-full">Cara Main</span>
          </button>
        </div>

        {/* Scrollable Tab Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-[1.6cqw] space-y-[1.4cqh]">
          {/* TAB 1: PASANG PERANGKAP */}
          {activeTab === 'traps' && (
            <div className="space-y-[1.2cqh]">
              {!isLocalTurn ? (
                <div
                  className="p-[1.2cqw] rounded-[0.9cqw] bg-amber-100 border border-[#2B2118] font-bold text-center"
                  style={{ fontSize: 'clamp(10px, 1.15cqw, 14px)' }}
                >
                  Giliran {currentPlayer?.name} sedang jalan. Perangkap hanya bisa dipasang saat giliranmu sebelum kocok dadu.
                </div>
              ) : !canRoll || isAnimatingTurn ? (
                <div
                  className="p-[1.2cqw] rounded-[0.9cqw] bg-amber-100 border border-[#2B2118] font-bold text-center"
                  style={{ fontSize: 'clamp(10px, 1.15cqw, 14px)' }}
                >
                  Perangkap hanya dapat dipasang sebelum mengocok dadu.
                </div>
              ) : (currentPlayer?.traps.length || 0) === 0 ? (
                <div
                  className="p-[1.6cqw] rounded-[0.9cqw] bg-white border border-[#EADBC4] text-center text-[#5C4B3B]"
                  style={{ fontSize: 'clamp(10px, 1.15cqw, 14px)' }}
                >
                  Tas perangkapmu sedang kosong (0/2). Beli di Toko Kelontong atau cari di Kartu Rezeki!
                </div>
              ) : (
                <div className="space-y-[1cqh]">
                  <p
                    className="text-[#5C4B3B]"
                    style={{ fontSize: 'clamp(10px, 1.15cqw, 14px)' }}
                  >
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
                        className={`cartoon-btn w-full p-[1cqw] rounded-[1.1cqw] flex items-center gap-[1cqw] text-left cursor-pointer ${
                          isPlacing ? 'bg-amber-300' : 'bg-white hover:bg-amber-50'
                        }`}
                      >
                        <div
                          className="w-[4.4cqw] h-[4.4cqw] min-w-[36px] min-h-[36px] rounded-full border-[1.5px] border-[#2B2118] flex items-center justify-center p-[0.35cqw] shrink-0 overflow-hidden"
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
                            className="font-bold"
                            style={{ fontSize: 'clamp(11px, 1.25cqw, 16px)' }}
                          >
                            {meta.name}
                          </div>
                          <div
                            className="text-[#5C4B3B]"
                            style={{ fontSize: 'clamp(9px, 1.05cqw, 13px)' }}
                          >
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

          {/* TAB 3: LIVE CHAT & REAKSI */}
          {activeTab === 'chat' && (
            <LiveChatPanel
              messages={chatMessages}
              players={players}
              currentPlayer={currentPlayer}
              isOnlineMode={isOnlineMode}
              localPlayerId={localPlayerId}
              onSendChat={onSendChat}
            />
          )}

          {/* TAB 4: DAFTAR PEMAIN & ASET */}
          {activeTab === 'players' && (
            <div className="grid grid-cols-2 gap-[1cqw]">
              {players.map((player, idx) => {
                const isActive = idx === currentPlayerIndex && !player.bankrupt;
                const charMeta =
                  CHARACTER_LIST.find((c) => c.id === player.character) ||
                  CHARACTER_LIST[0];
                const ownedTiles = getOwnedTiles(player.id);

                return (
                  <div
                    key={player.id}
                    className={`rounded-[1.1cqw] p-[1cqw] ${
                      player.bankrupt
                        ? 'bg-slate-200/80 border border-slate-400 opacity-65'
                        : isActive
                        ? 'cartoon-box bg-[#FFFDF4] ring-2 ring-orange-400'
                        : 'cartoon-box-sm bg-white'
                    }`}
                  >
                    <div className="flex items-center gap-[0.8cqw]">
                      <div
                        className="w-[4cqw] h-[4cqw] min-w-[34px] min-h-[34px] rounded-full bg-amber-50/70 flex items-center justify-center p-[0.3cqw] shrink-0 overflow-hidden"
                        style={{
                          border: `2.5px solid ${
                            player.bankrupt ? '#94A3B8' : player.color
                          }`,
                        }}
                      >
                        <PaperCutout
                          src={charMeta.spriteUrl}
                          alt={player.name}
                          className="w-full h-full"
                          withShadow={false}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-[0.4cqw]">
                          <span
                            className="font-display font-bold truncate"
                            style={{ fontSize: 'clamp(10px, 1.2cqw, 15px)' }}
                          >
                            {player.name}
                            {isOnlineMode && player.id === localPlayerId && ' (Kamu)'}
                          </span>
                          {player.bankrupt && (
                            <span
                              className="inline-flex items-center gap-[0.25cqw] font-bold text-rose-700"
                              style={{ fontSize: 'clamp(8px, 0.95cqw, 11px)' }}
                            >
                              <Skull className="w-[1cqw] h-[1cqw]" /> Gugur
                            </span>
                          )}
                        </div>
                        <div
                          className="flex items-center gap-[0.35cqw] font-extrabold text-emerald-700 tabular-nums"
                          style={{ fontSize: 'clamp(10px, 1.15cqw, 14px)' }}
                        >
                          <Banknote className="w-[1.15cqw] h-[1.15cqw]" />
                          <span>{formatRupiah(player.money)}</span>
                        </div>
                        <div
                          className="text-[#5C4B3B] flex flex-wrap gap-x-[0.5cqw]"
                          style={{ fontSize: 'clamp(8px, 0.95cqw, 12px)' }}
                        >
                          <span>Aset: {ownedTiles.length}</span>
                          <span>·</span>
                          <span>Perangkap: {player.traps.length}/2</span>
                          {player.inJail && <span className="font-bold">· Cuci Piring</span>}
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
                      <div className="mt-[0.8cqh] pt-[0.7cqh] border-t border-[#F0E4CE] flex flex-wrap gap-[0.4cqw]">
                        {ownedTiles.map((tile) => {
                          const lvl = properties[tile.id]?.level || 1;
                          return (
                            <span
                              key={tile.id}
                              className="inline-flex items-center gap-[0.3cqw] font-bold px-[0.45cqw] py-[0.15cqh] rounded-[0.4cqw] border border-[#2B2118]/30 bg-[#FFF8EB]"
                              style={{ fontSize: 'clamp(8px, 0.9cqw, 11px)' }}
                            >
                              <span
                                className="w-[0.55cqw] h-[0.55cqw] min-w-[6px] min-h-[6px] rounded-full"
                                style={{ backgroundColor: tile.colorHex || '#F97316' }}
                              />
                              <span>{tile.shortName}</span>
                              <span className="inline-flex text-amber-500">
                                {Array.from({ length: lvl }).map((_, i) => (
                                  <Star
                                    key={i}
                                    className="w-[0.75cqw] h-[0.75cqw] min-w-[8px] min-h-[8px] fill-current"
                                  />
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

          {/* TAB 5: CARA MAIN */}
          {activeTab === 'guide' && (
            <div
              className="grid grid-cols-2 gap-[1cqw] leading-relaxed text-[#3E3125]"
              style={{ fontSize: 'clamp(9px, 1.05cqw, 13px)' }}
            >
              <div className="rounded-[0.9cqw] p-[1cqw] bg-amber-50 border border-amber-200">
                <div className="font-display font-bold text-[#2B2118] mb-[0.3cqh]">
                  🎯 Tujuan Utama
                </div>
                <p>
                  Kumpulkan aset keluarga sebanyak-banyaknya dan jadilah pemain terakhir yang bertahan tanpa bangkrut!
                </p>
              </div>

              <div className="rounded-[0.9cqw] p-[1cqw] bg-sky-50 border border-sky-200">
                <div className="font-display font-bold text-[#2B2118] mb-[0.3cqh]">
                  🎲 Giliran &amp; Dadu
                </div>
                <p>
                  Tekan <strong>Kocok Dadu</strong> saat giliranmu tiba. Jika keluar{' '}
                  <strong>dadu kembar</strong>, dapat bonus jalan lagi (3x kembar masuk{' '}
                  <em>Cuci Piring</em>). Lewat <strong>START</strong> dapat{' '}
                  <strong>+Rp 200.000</strong>.
                </p>
              </div>

              <div className="rounded-[0.9cqw] p-[1cqw] bg-emerald-50 border border-emerald-200">
                <div className="font-display font-bold text-[#2B2118] mb-[0.3cqh]">
                  🏠 Beli &amp; Upgrade Aset
                </div>
                <p>
                  Berhenti di petak kosong untuk membeli. Jika berhenti di aset sendiri, lakukan{' '}
                  <strong>Upgrade</strong> (hingga Level 3) agar sewa lawan berlipat ganda!
                </p>
              </div>

              <div className="rounded-[0.9cqw] p-[1cqw] bg-orange-50 border border-orange-200">
                <div className="font-display font-bold text-[#2B2118] mb-[0.3cqh]">
                  🩴 Lempar Properti (Tap Pion Lawan!)
                </div>
                <p>
                  Ketuk langsung <strong>pion karakter lawan</strong> di papan kapan saja tanpa menunggu giliran, lalu pilih stiker mini <strong>Sendal, Pot, Bunga, atau Palu</strong>!
                </p>
              </div>

              <div className="rounded-[0.9cqw] p-[1cqw] bg-rose-50 border border-rose-200">
                <div className="font-display font-bold text-[#2B2118] mb-[0.4cqh]">
                  💣 Perangkap Jalan
                </div>
                <ul className="space-y-[0.3cqh] pl-[1.2cqw] list-disc">
                  <li>
                    <em>Lem Lengket:</em> Lewat 1 giliran.
                  </li>
                  <li>
                    <em>Kotoran:</em> Bayar denda Rp 50.000 ke pemasang.
                  </li>
                  <li>
                    <em>Petasan Kaget:</em> Terpental mundur 3 petak.
                  </li>
                  <li>
                    <em>Omelan Tetangga:</em> Tak bisa beli/tagih sewa 1 putaran.
                  </li>
                </ul>
              </div>

              <div className="rounded-[0.9cqw] p-[1cqw] bg-purple-50 border border-purple-200">
                <div className="font-display font-bold text-[#2B2118] mb-[0.3cqh]">
                  🎭 Kartu Drama &amp; Rezeki
                </div>
                <p>
                  Berhenti di petak kejutan untuk menarik kartu acak yang bisa memberi bonus THR, perangkap gratis, atau drama keluarga tak terduga!
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Footer System Controls: Suara, Fullscreen, Lobby + Developer Credit */}
        <div className="px-[1.5cqw] py-[1cqh] border-t border-[#EFE2CC] bg-white flex items-center justify-between gap-[1cqw] shrink-0">
          <div
            className="font-bold text-[#6B5847] hidden sm:block truncate"
            style={{ fontSize: 'clamp(9px, 1cqw, 12px)' }}
          >
            Pengembang: <span className="text-[#2B2118] font-extrabold">Irham Halik</span>
          </div>

          <div className="flex items-center gap-[0.7cqw] flex-1 sm:flex-initial justify-end">
            <button
              type="button"
              onClick={onToggleMute}
              className="cartoon-btn py-[0.65cqh] px-[1.1cqw] rounded-[0.8cqw] bg-[#FFF8EB] font-bold inline-flex items-center justify-center gap-[0.4cqw] cursor-pointer"
              style={{ fontSize: 'clamp(9px, 1.05cqw, 13px)' }}
            >
              {muted ? (
                <VolumeX className="w-[1.2cqw] h-[1.2cqw] text-rose-600" />
              ) : (
                <Volume2 className="w-[1.2cqw] h-[1.2cqw] text-emerald-700" />
              )}
              <span>{muted ? 'Suara Mati' : 'Suara Aktif'}</span>
            </button>

            {supportsFullscreen && (
              <button
                type="button"
                onClick={onToggleFullscreen}
                className="cartoon-btn py-[0.65cqh] px-[1.1cqw] rounded-[0.8cqw] bg-[#FFF8EB] font-bold inline-flex items-center justify-center gap-[0.4cqw] cursor-pointer"
                style={{ fontSize: 'clamp(9px, 1.05cqw, 13px)' }}
              >
                {isFullscreen ? (
                  <Minimize2 className="w-[1.2cqw] h-[1.2cqw] text-sky-700" />
                ) : (
                  <Maximize2 className="w-[1.2cqw] h-[1.2cqw] text-sky-700" />
                )}
                <span>{isFullscreen ? 'Keluar Fullscreen' : 'Layar Penuh'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                onClose();
                onReturnToLobby();
              }}
              className="cartoon-btn py-[0.65cqh] px-[1.1cqw] rounded-[0.8cqw] bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold inline-flex items-center justify-center gap-[0.4cqw] cursor-pointer"
              style={{ fontSize: 'clamp(9px, 1.05cqw, 13px)' }}
            >
              <Home className="w-[1.2cqw] h-[1.2cqw]" />
              <span>Keluar ke Lobby</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

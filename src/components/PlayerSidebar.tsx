import React, { useState } from 'react';
import { BOARD_TILES, CHARACTER_LIST } from '../data/gameData';
import {
  ChatMessage,
  Player,
  PropertyState,
} from '../types/game';
import { formatRupiah } from '../utils/format';
import { SpriteAnimator } from './SpriteAnimator';
import { LiveChatPanel } from './LiveChatPanel';
import {
  ShieldAlert,
  Banknote,
  BookOpen,
  Star,
  Skull,
  Send,
  Users,
} from 'lucide-react';

interface PlayerSidebarProps {
  players: Player[];
  currentPlayerIndex: number;
  properties: Record<number, PropertyState>;
  chatMessages: ChatMessage[];
  isOnlineMode: boolean;
  localPlayerId: number | null;
  onOpenThrowModal: () => void;
  onOpenTrapMenu: () => void;
  onSendChat: (senderId: number, text: string) => void;
}

type SidebarTab = 'players' | 'guide';

export const PlayerSidebar: React.FC<PlayerSidebarProps> = ({
  players,
  currentPlayerIndex,
  properties,
  chatMessages,
  isOnlineMode,
  localPlayerId,
  onOpenThrowModal,
  onOpenTrapMenu,
  onSendChat,
}) => {
  const currentPlayer = players[currentPlayerIndex];
  const activePlayers = players.filter((p) => !p.bankrupt);
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>('players');

  const getOwnedTiles = (playerId: number) =>
    BOARD_TILES.filter((t) => properties[t.id]?.ownerId === playerId);

  return (
    <div className="flex flex-col gap-2.5 w-full h-full min-h-0 overflow-hidden">
      {/* Top Card: Live Chat Keluarga (replaces old Kocok Dadu box) */}
      <LiveChatPanel
        messages={chatMessages}
        players={players}
        currentPlayer={currentPlayer}
        isOnlineMode={isOnlineMode}
        localPlayerId={localPlayerId}
        variant="sidebar"
        onSendChat={onSendChat}
      />

      {/* Player Action Bar: "Lempar" directly to the LEFT of "Perangkap" */}
      <div className="cartoon-box bg-white rounded-2xl p-2 grid grid-cols-2 gap-2 shrink-0">
        <button
          type="button"
          disabled={activePlayers.length < 2}
          onClick={onOpenThrowModal}
          className="cartoon-btn py-2 px-3 rounded-xl bg-amber-300 hover:bg-amber-400 disabled:bg-slate-200 disabled:text-slate-400 text-[#2B2118] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Send className="w-4 h-4 text-orange-700 shrink-0" />
          <span>Lempar</span>
        </button>

        <button
          type="button"
          onClick={onOpenTrapMenu}
          className="cartoon-btn py-2 px-3 rounded-xl bg-rose-100 hover:bg-rose-200 text-rose-800 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>Perangkap</span>
          {(currentPlayer?.traps.length || 0) > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] leading-none font-extrabold">
              {currentPlayer?.traps.length}
            </span>
          )}
        </button>
      </div>

      {/* Tabbed Lower Panel (Players | Logs) */}
      <div className="cartoon-box bg-white rounded-2xl flex-1 min-h-0 flex flex-col overflow-hidden">
        <div className="grid grid-cols-2 gap-1 p-1.5 bg-[#FFF4E0] border-b-2 border-[#2B2118] shrink-0">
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
            onClick={() => setSidebarTab('guide')}
            className={`py-1.5 px-2 rounded-lg text-xs font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer ${
              sidebarTab === 'guide'
                ? 'bg-sky-600 text-white shadow-sm border border-[#2B2118]'
                : 'text-[#5C4B3B] hover:bg-white/60'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Cara Main</span>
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

          {sidebarTab === 'guide' && (
            <div className="space-y-2 text-xs leading-relaxed text-[#3E3125]">
              <div className="rounded-xl p-2.5 bg-amber-50 border border-amber-200">
                <div className="font-display font-bold text-[#2B2118] mb-0.5">
                  🎯 Tujuan Utama
                </div>
                <p>
                  Kumpulkan aset keluarga sebanyak-banyaknya dan jadilah pemain terakhir yang bertahan tanpa bangkrut!
                </p>
              </div>

              <div className="rounded-xl p-2.5 bg-sky-50 border border-sky-200">
                <div className="font-display font-bold text-[#2B2118] mb-0.5">
                  🎲 Giliran &amp; Dadu
                </div>
                <p>
                  Tekan <strong>Kocok Dadu</strong> saat giliranmu tiba. Jika keluar{' '}
                  <strong>dadu kembar</strong>, kamu dapat bonus jalan lagi (3x kembar berturut-turut otomatis masuk{' '}
                  <em>Kamar Mandi / Cuci Piring</em>). Lewat <strong>START</strong> dapat gaji{' '}
                  <strong>+Rp 200.000</strong>.
                </p>
              </div>

              <div className="rounded-xl p-2.5 bg-emerald-50 border border-emerald-200">
                <div className="font-display font-bold text-[#2B2118] mb-0.5">
                  🏠 Beli &amp; Upgrade Aset
                </div>
                <p>
                  Berhenti di petak kosong untuk membelinya. Jika berhenti di aset milikmu sendiri, lakukan{' '}
                  <strong>Upgrade</strong> (hingga Level 3) agar biaya sewa lawan naik berlipat ganda!
                </p>
              </div>

              <div className="rounded-xl p-2.5 bg-rose-50 border border-rose-200">
                <div className="font-display font-bold text-[#2B2118] mb-1">
                  💣 Perangkap Jalan
                </div>
                <p className="mb-1.5">
                  Beli item perangkap di <strong>Toko Kelontong</strong> (atau dapatkan dari kartu) lalu pasang di petak jalan kosong untuk menjebak lawan:
                </p>
                <ul className="space-y-1 pl-3.5 list-disc text-[11px]">
                  <li>
                    <em>Lem Lengket:</em> Lawan kehilangan 1 giliran.
                  </li>
                  <li>
                    <em>Kotoran:</em> Lawan bayar denda cuci sepatu <strong>Rp 50.000</strong> langsung ke kamu.
                  </li>
                  <li>
                    <em>Petasan Kaget:</em> Meledak dan mendorong lawan mundur <strong>3 petak</strong>.
                  </li>
                  <li>
                    <em>Omelan Tetangga:</em> Lawan tidak bisa beli aset atau tagih sewa selama 1 putaran.
                  </li>
                </ul>
              </div>

              <div className="rounded-xl p-2.5 bg-orange-50 border border-orange-200">
                <div className="font-display font-bold text-[#2B2118] mb-0.5">
                  🩴 Lempar Properti (Bebas Kapan Saja!)
                </div>
                <p>
                  Tombol <strong>Lempar</strong> selalu aktif sepanjang permainan tanpa harus menunggu giliran! Pilih target pemain lain dan lempar sendal jepit, bantal, atau kacang untuk bikin heboh.
                </p>
              </div>

              <div className="rounded-xl p-2.5 bg-purple-50 border border-purple-200">
                <div className="font-display font-bold text-[#2B2118] mb-0.5">
                  🎭 Kartu Drama &amp; Rezeki
                </div>
                <p>
                  Berhenti di petak kejutan untuk menarik kartu acak yang bisa memberi bonus THR atau drama tak terduga.
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

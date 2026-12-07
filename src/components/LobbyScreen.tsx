import React, { useState } from 'react';
import { CHARACTER_LIST, COLOR_PALETTE } from '../data/gameData';
import { CharacterId } from '../types/game';
import { formatRupiah } from '../utils/format';
import { OnlineLobbyMember, PlayMode } from '../utils/multiplayer';
import { soundEngine } from '../utils/sound';
import { SpriteAnimator } from './SpriteAnimator';
import {
  Play,
  Users,
  Coins,
  Sparkles,
  ShieldAlert,
  Wifi,
  Smartphone,
  Copy,
  Check,
  LogIn,
  PlusCircle,
  Loader2,
  XCircle,
  Maximize2,
  Volume2,
} from 'lucide-react';

export interface PlayerSetupConfig {
  name: string;
  character: CharacterId;
  color: string;
  colorName: string;
}

export interface OnlineSessionInfo {
  role: 'host' | 'client' | null;
  roomCode: string;
  status: 'idle' | 'connecting' | 'waiting' | 'connected' | 'error';
  errorMsg?: string;
  members: OnlineLobbyMember[];
  localPlayerId: number | null;
}

interface LobbyScreenProps {
  onlineState: OnlineSessionInfo;
  onStartLocalGame: (players: PlayerSetupConfig[], startingMoney: number) => void;
  onCreateOnlineRoom: (
    hostProfile: PlayerSetupConfig,
    startingMoney: number
  ) => void;
  onJoinOnlineRoom: (roomCode: string, profile: PlayerSetupConfig) => void;
  onUpdateOnlineProfile: (profile: PlayerSetupConfig) => void;
  onStartOnlineGame: () => void;
  onLeaveOnlineRoom: () => void;
  isNonLaptop?: boolean;
  isFullscreen?: boolean;
  supportsFullscreen?: boolean;
  onEnterFullscreen?: () => void;
}

const DEFAULT_SETUPS: PlayerSetupConfig[] = [
  {
    name: 'Bapak',
    character: 'bapak',
    color: COLOR_PALETTE[1].hex,
    colorName: COLOR_PALETTE[1].name,
  },
  {
    name: 'Ibu',
    character: 'ibu',
    color: COLOR_PALETTE[0].hex,
    colorName: COLOR_PALETTE[0].name,
  },
  {
    name: 'Kakak',
    character: 'kakak',
    color: COLOR_PALETTE[3].hex,
    colorName: COLOR_PALETTE[3].name,
  },
  {
    name: 'Adek',
    character: 'adek',
    color: COLOR_PALETTE[4].hex,
    colorName: COLOR_PALETTE[4].name,
  },
];

const STARTING_MONEY_OPTIONS = [
  { label: 'Rp 750.000 (Cepat)', value: 750000 },
  { label: 'Rp 1.000.000 (Standar)', value: 1000000 },
  { label: 'Rp 1.500.000 (Sultan)', value: 1500000 },
];

export const LobbyScreen: React.FC<LobbyScreenProps> = ({
  onlineState,
  onStartLocalGame,
  onCreateOnlineRoom,
  onJoinOnlineRoom,
  onUpdateOnlineProfile,
  onStartOnlineGame,
  onLeaveOnlineRoom,
  isNonLaptop = false,
  isFullscreen = false,
  supportsFullscreen = false,
  onEnterFullscreen,
}) => {
  const [playMode, setPlayMode] = useState<PlayMode>('local');
  const [playerCount, setPlayerCount] = useState<number>(4);
  const [setups, setSetups] = useState<PlayerSetupConfig[]>(DEFAULT_SETUPS);
  const [startingMoney, setStartingMoney] = useState<number>(1000000);

  // Online form state
  const [onlineAction, setOnlineAction] = useState<'host' | 'join'>('host');
  const [joinCode, setJoinCode] = useState<string>('');
  const [onlineProfile, setOnlineProfile] = useState<PlayerSetupConfig>({
    name: 'Bapak',
    character: 'bapak',
    color: COLOR_PALETTE[1].hex,
    colorName: COLOR_PALETTE[1].name,
  });
  const [copied, setCopied] = useState<boolean>(false);
  const [audioTested, setAudioTested] = useState<boolean>(() =>
    soundEngine.isUnlocked()
  );

  const handleTestSound = async () => {
    await soundEngine.unlockAndConfirm();
    setAudioTested(true);
  };

  const updatePlayer = (index: number, partial: Partial<PlayerSetupConfig>) => {
    setSetups((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, ...partial } : item))
    );
  };

  const updateOnlineProfileField = (partial: Partial<PlayerSetupConfig>) => {
    const updated = { ...onlineProfile, ...partial };
    setOnlineProfile(updated);
    if (onlineState.status === 'waiting' || onlineState.status === 'connected') {
      onUpdateOnlineProfile(updated);
    }
  };

  const handleStartLocal = (e: React.FormEvent) => {
    e.preventDefault();
    void soundEngine.unlockAndConfirm();
    const activeSetups = setups.slice(0, playerCount).map((p, i) => ({
      ...p,
      name: p.name.trim() || `Pemain ${i + 1}`,
    }));
    onStartLocalGame(activeSetups, startingMoney);
  };

  const handleCopyCode = async () => {
    if (!onlineState.roomCode) return;
    try {
      await navigator.clipboard.writeText(onlineState.roomCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  const handleSwitchMode = (mode: PlayMode) => {
    if (mode === 'local' && onlineState.role) {
      onLeaveOnlineRoom();
    }
    setPlayMode(mode);
  };

  const onlineCharMeta =
    CHARACTER_LIST.find((c) => c.id === onlineProfile.character) || CHARACTER_LIST[0];

  return (
    <div className="min-h-[100dvh] bg-[#FFF8EB] text-[#2B2118] py-4 sm:py-6 px-3 sm:px-6 lg:px-8 flex flex-col items-center justify-center">
      <div className="w-full max-w-6xl">
        {isNonLaptop && supportsFullscreen && !isFullscreen && onEnterFullscreen && (
          <div className="mb-4 max-w-xl mx-auto">
            <button
              type="button"
              onClick={onEnterFullscreen}
              className="cartoon-btn w-full py-2.5 px-4 rounded-xl bg-amber-300 hover:bg-amber-400 text-[#2B2118] text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Maximize2 className="w-4 h-4 shrink-0" />
              <span>Aktifkan Mode Layar Penuh (Direkomendasikan di HP/Tablet)</span>
            </button>
          </div>
        )}
        {/* Hero Title Banner */}
        <div className="text-center mb-5 sm:mb-7">
          <div className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold tracking-wide text-orange-700 mb-2">
            <span>1 Perangkat Pass & Play</span>
            <span aria-hidden="true">·</span>
            <span>Online Lintas HP (WebRTC PeerJS)</span>
          </div>
          <h1
            className="text-3xl sm:text-5xl font-bold tracking-tight text-[#2B2118]"
            style={{ textWrap: 'balance' }}
          >
            MONOPOLI : <span className="text-orange-600">DRAMA KELUARGA</span>
          </h1>
          <p className="mt-2 text-sm sm:text-base text-[#5C4B3B] max-w-2xl mx-auto">
            Kuasai aset kebutuhan rumah tangga, pasang perangkap jalan, dan main bareng di satu layar atau dari HP masing-masing!
          </p>

          <div className="mt-3 flex justify-center">
            <button
              type="button"
              onClick={() => void handleTestSound()}
              className={`cartoon-btn px-4 py-2 rounded-xl text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 cursor-pointer ${
                audioTested
                  ? 'bg-emerald-100 hover:bg-emerald-200 text-emerald-900'
                  : 'bg-amber-200 hover:bg-amber-300 text-[#2B2118]'
              }`}
            >
              <Volume2 className="w-4 h-4 shrink-0" />
              <span>
                {audioTested ? 'Suara Aktif ✓ (Uji Lagi)' : 'Uji / Aktifkan Suara'}
              </span>
            </button>
          </div>
        </div>

        {/* Mode Switcher */}
        <div className="max-w-xl mx-auto mb-6">
          <div className="cartoon-box bg-white rounded-2xl p-1.5 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => handleSwitchMode('local')}
              className={`py-2.5 px-3 rounded-xl font-display font-bold text-sm sm:text-base inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                playMode === 'local'
                  ? 'bg-orange-500 text-white shadow-sm'
                  : 'text-[#5C4B3B] hover:bg-amber-50'
              }`}
            >
              <Smartphone className="w-4 h-4 shrink-0" />
              <span>1 Perangkat (Pass & Play)</span>
            </button>
            <button
              type="button"
              onClick={() => handleSwitchMode('online')}
              className={`py-2.5 px-3 rounded-xl font-display font-bold text-sm sm:text-base inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                playMode === 'online'
                  ? 'bg-sky-600 text-white shadow-sm'
                  : 'text-[#5C4B3B] hover:bg-sky-50'
              }`}
            >
              <Wifi className="w-4 h-4 shrink-0" />
              <span>Online Lintas HP</span>
            </button>
          </div>
        </div>

        {/* MODE 1: PASS & PLAY LOCAL */}
        {playMode === 'local' && (
          <form onSubmit={handleStartLocal} className="space-y-6">
            <div className="cartoon-box bg-white rounded-2xl p-4 sm:p-5 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
              <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="flex items-center gap-2 text-sm font-bold text-[#2B2118]">
                  <Users className="w-4 h-4 text-orange-600 shrink-0" />
                  <span>Jumlah Pemain</span>
                </div>
                <div className="flex items-center gap-2 bg-[#FFF4E0] p-1 rounded-xl border-2 border-[#2B2118]">
                  {[2, 3, 4].map((count) => (
                    <button
                      key={count}
                      type="button"
                      onClick={() => setPlayerCount(count)}
                      className={`px-4 py-1.5 rounded-lg text-sm font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        playerCount === count
                          ? 'bg-orange-500 text-white shadow-sm'
                          : 'text-[#5C4B3B] hover:bg-orange-100'
                      }`}
                    >
                      {count} Pemain
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="flex items-center gap-2 text-sm font-bold text-[#2B2118]">
                  <Coins className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>Modal Awal</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 bg-[#FFF4E0] p-1 rounded-xl border-2 border-[#2B2118]">
                  {STARTING_MONEY_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setStartingMoney(opt.value)}
                      className={`px-3 py-1.5 rounded-lg text-xs sm:text-sm font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                        startingMoney === opt.value
                          ? 'bg-emerald-600 text-white shadow-sm'
                          : 'text-[#5C4B3B] hover:bg-emerald-100'
                      }`}
                    >
                      {formatRupiah(opt.value)}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div
              className={`grid grid-cols-1 sm:grid-cols-2 ${
                playerCount === 3
                  ? 'lg:grid-cols-3'
                  : playerCount === 4
                  ? 'lg:grid-cols-4'
                  : 'lg:grid-cols-2 max-w-3xl mx-auto'
              } gap-4`}
            >
              {setups.slice(0, playerCount).map((player, idx) => {
                const charMeta =
                  CHARACTER_LIST.find((c) => c.id === player.character) ||
                  CHARACTER_LIST[0];

                return (
                  <div
                    key={idx}
                    className="cartoon-box bg-white rounded-2xl p-4 flex flex-col gap-4"
                  >
                    <div className="flex items-center justify-between border-b-2 border-[#F3E6D0] pb-2.5">
                      <span className="text-xs font-extrabold uppercase tracking-wider text-[#7A6652]">
                        Pemain {idx + 1}
                      </span>
                      <span
                        className="w-4 h-4 rounded-full border-2 border-[#2B2118]"
                        style={{ backgroundColor: player.color }}
                        title={player.colorName}
                      />
                    </div>

                    <div className="flex items-center gap-3">
                      <div
                        className="w-16 h-16 rounded-full bg-amber-50/70 flex items-center justify-center p-1.5 shrink-0"
                        style={{
                          border: `3px solid ${player.color}`,
                          boxShadow: '0 3px 0 #2B2118',
                        }}
                      >
                        <SpriteAnimator
                          src={charMeta.spriteUrl}
                          alt={charMeta.defaultName}
                          aspectRatio={charMeta.aspectRatio}
                          animate={false}
                          className="h-full"
                          fallbackLabel={charMeta.defaultName}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-bold text-[#2B2118] truncate">
                          {charMeta.defaultName}
                        </div>
                        <div className="text-xs text-[#6B5847] leading-snug">
                          {charMeta.tagline}
                        </div>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor={`player-name-${idx}`}
                        className="block text-xs font-bold text-[#5C4B3B] mb-1"
                      >
                        Nama Panggilan
                      </label>
                      <input
                        id={`player-name-${idx}`}
                        type="text"
                        maxLength={14}
                        value={player.name}
                        onChange={(e) => updatePlayer(idx, { name: e.target.value })}
                        placeholder={DEFAULT_SETUPS[idx].name}
                        className="w-full px-3 py-2 rounded-xl border-2 border-[#2B2118] bg-[#FFFDF9] text-sm font-bold text-[#2B2118] focus:outline-none focus:ring-2 focus:ring-orange-400"
                      />
                    </div>

                    <div>
                      <span className="block text-xs font-bold text-[#5C4B3B] mb-1.5">
                        Pilih Pion Karakter
                      </span>
                      <div className="grid grid-cols-4 gap-1.5">
                        {CHARACTER_LIST.map((charOpt) => {
                          const selected = player.character === charOpt.id;
                          return (
                            <button
                              key={charOpt.id}
                              type="button"
                              onClick={() =>
                                updatePlayer(idx, { character: charOpt.id })
                              }
                              className={`flex flex-col items-center p-1.5 rounded-xl border-2 transition-all cursor-pointer ${
                                selected
                                  ? 'bg-amber-100 border-[#2B2118] shadow-[0_2px_0_#2B2118]'
                                  : 'bg-white border-transparent hover:border-[#D5C3AA]'
                              }`}
                              title={charOpt.defaultName}
                            >
                              <div className="w-9 h-9 flex items-center justify-center">
                                <SpriteAnimator
                                  src={charOpt.spriteUrl}
                                  alt={charOpt.defaultName}
                                  aspectRatio={charOpt.aspectRatio}
                                  animate={false}
                                  className="h-full"
                                />
                              </div>
                              <span className="text-[10px] font-bold text-[#2B2118] mt-0.5 truncate max-w-full">
                                {charOpt.defaultName}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <span className="block text-xs font-bold text-[#5C4B3B] mb-1.5">
                        Warna Indikator
                      </span>
                      <div className="flex items-center justify-between gap-1.5">
                        {COLOR_PALETTE.map((col) => {
                          const active = player.color === col.hex;
                          return (
                            <button
                              key={col.hex}
                              type="button"
                              onClick={() =>
                                updatePlayer(idx, {
                                  color: col.hex,
                                  colorName: col.name,
                                })
                              }
                              aria-label={col.name}
                              title={col.name}
                              className={`w-7 h-7 rounded-full border-2 cursor-pointer transition-transform ${
                                active
                                  ? 'border-[#2B2118] scale-115 ring-2 ring-amber-300'
                                  : 'border-[#2B2118]/40 hover:scale-105'
                              }`}
                              style={{ backgroundColor: col.hex }}
                            />
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-1">
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-5 gap-y-2 text-xs sm:text-sm text-[#5C4B3B] font-medium">
                <span className="inline-flex items-center gap-1.5">
                  <Coins className="w-4 h-4 text-emerald-600" />
                  Lewat Start +Rp 200.000
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4 text-rose-600" />
                  4 Perangkap Jalan Usil
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-amber-600" />
                  Efek Suara Kartun Sintetis
                </span>
              </div>

              <button
                type="submit"
                className="cartoon-btn w-full sm:w-auto px-8 py-3.5 rounded-2xl bg-orange-500 hover:bg-orange-600 text-white font-display text-lg sm:text-xl font-bold tracking-wide inline-flex items-center justify-center gap-2.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Play className="w-5 h-5 fill-current" />
                <span>Mulai Bermain!</span>
              </button>
            </div>
          </form>
        )}

        {/* MODE 2: ONLINE LINTAS PERANGKAT (PEERJS WEBRTC) */}
        {playMode === 'online' && (
          <div className="max-w-4xl mx-auto grid grid-cols-1 lg:grid-cols-[360px_minmax(0,1fr)] gap-5 items-start">
            {/* Left: Profil Karakter Sendiri */}
            <div className="cartoon-box bg-white rounded-2xl p-4 sm:p-5 space-y-4">
              <div className="border-b-2 border-[#F3E6D0] pb-2.5">
                <h2 className="font-display text-lg font-bold text-[#2B2118]">
                  Profil Pemainmu
                </h2>
                <p className="text-xs text-[#6B5847]">
                  Atur nama & karaktermu sebelum masuk room.
                </p>
              </div>

              <div className="flex items-center gap-3">
                <div
                  className="w-16 h-16 rounded-full bg-amber-50/70 flex items-center justify-center p-1.5 shrink-0"
                  style={{
                    border: `3px solid ${onlineProfile.color}`,
                    boxShadow: '0 3px 0 #2B2118',
                  }}
                >
                  <SpriteAnimator
                    src={onlineCharMeta.spriteUrl}
                    alt={onlineCharMeta.defaultName}
                    aspectRatio={onlineCharMeta.aspectRatio}
                    animate={false}
                    className="h-full"
                    fallbackLabel={onlineCharMeta.defaultName}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-bold text-[#2B2118]">
                    {onlineCharMeta.defaultName}
                  </div>
                  <div className="text-xs text-[#6B5847]">
                    {onlineCharMeta.tagline}
                  </div>
                </div>
              </div>

              <div>
                <label
                  htmlFor="online-player-name"
                  className="block text-xs font-bold text-[#5C4B3B] mb-1"
                >
                  Nama Panggilan
                </label>
                <input
                  id="online-player-name"
                  type="text"
                  maxLength={14}
                  value={onlineProfile.name}
                  onChange={(e) =>
                    updateOnlineProfileField({ name: e.target.value })
                  }
                  placeholder="Nama Kamu"
                  className="w-full px-3 py-2 rounded-xl border-2 border-[#2B2118] bg-[#FFFDF9] text-sm font-bold text-[#2B2118] focus:outline-none focus:ring-2 focus:ring-sky-400"
                />
              </div>

              <div>
                <span className="block text-xs font-bold text-[#5C4B3B] mb-1.5">
                  Pilih Pion Karakter
                </span>
                <div className="grid grid-cols-4 gap-1.5">
                  {CHARACTER_LIST.map((charOpt) => {
                    const selected = onlineProfile.character === charOpt.id;
                    return (
                      <button
                        key={charOpt.id}
                        type="button"
                        onClick={() =>
                          updateOnlineProfileField({ character: charOpt.id })
                        }
                        className={`flex flex-col items-center p-1.5 rounded-xl border-2 transition-all cursor-pointer ${
                          selected
                            ? 'bg-sky-100 border-[#2B2118] shadow-[0_2px_0_#2B2118]'
                            : 'bg-white border-transparent hover:border-[#D5C3AA]'
                        }`}
                      >
                        <div className="w-9 h-9 flex items-center justify-center">
                          <SpriteAnimator
                            src={charOpt.spriteUrl}
                            alt={charOpt.defaultName}
                            aspectRatio={charOpt.aspectRatio}
                            animate={false}
                            className="h-full"
                          />
                        </div>
                        <span className="text-[10px] font-bold text-[#2B2118] mt-0.5 truncate max-w-full">
                          {charOpt.defaultName}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <span className="block text-xs font-bold text-[#5C4B3B] mb-1.5">
                  Warna Indikator
                </span>
                <div className="flex items-center justify-between gap-1.5">
                  {COLOR_PALETTE.map((col) => {
                    const active = onlineProfile.color === col.hex;
                    return (
                      <button
                        key={col.hex}
                        type="button"
                        onClick={() =>
                          updateOnlineProfileField({
                            color: col.hex,
                            colorName: col.name,
                          })
                        }
                        aria-label={col.name}
                        className={`w-7 h-7 rounded-full border-2 cursor-pointer transition-transform ${
                          active
                            ? 'border-[#2B2118] scale-115 ring-2 ring-sky-300'
                            : 'border-[#2B2118]/40 hover:scale-105'
                        }`}
                        style={{ backgroundColor: col.hex }}
                      />
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Right: Buat Room / Gabung Room */}
            <div className="cartoon-box bg-white rounded-2xl p-4 sm:p-5 space-y-4">
              {onlineState.role === null ? (
                <>
                  <div className="grid grid-cols-2 gap-2 bg-[#FFF4E0] p-1 rounded-xl border-2 border-[#2B2118]">
                    <button
                      type="button"
                      onClick={() => setOnlineAction('host')}
                      className={`py-2 px-3 rounded-lg text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                        onlineAction === 'host'
                          ? 'bg-sky-600 text-white shadow-sm'
                          : 'text-[#5C4B3B] hover:bg-sky-50'
                      }`}
                    >
                      <PlusCircle className="w-4 h-4" />
                      <span>Buat Room (Host)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setOnlineAction('join')}
                      className={`py-2 px-3 rounded-lg text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                        onlineAction === 'join'
                          ? 'bg-emerald-600 text-white shadow-sm'
                          : 'text-[#5C4B3B] hover:bg-emerald-50'
                      }`}
                    >
                      <LogIn className="w-4 h-4" />
                      <span>Gabung Room</span>
                    </button>
                  </div>

                  {onlineState.status === 'error' && onlineState.errorMsg && (
                    <div className="p-3 rounded-xl bg-rose-50 border-2 border-rose-400 text-rose-800 text-xs font-bold flex items-center gap-2">
                      <XCircle className="w-4 h-4 shrink-0" />
                      <span>{onlineState.errorMsg}</span>
                    </div>
                  )}

                  {onlineAction === 'host' ? (
                    <div className="space-y-4">
                      <div>
                        <span className="block text-xs font-bold text-[#5C4B3B] mb-1.5">
                          Modal Awal Permainan
                        </span>
                        <div className="flex flex-wrap gap-1.5 bg-[#FFF4E0] p-1 rounded-xl border-2 border-[#2B2118]">
                          {STARTING_MONEY_OPTIONS.map((opt) => (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() => setStartingMoney(opt.value)}
                              className={`flex-1 px-2.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer tabular-nums whitespace-nowrap ${
                                startingMoney === opt.value
                                  ? 'bg-emerald-600 text-white'
                                  : 'text-[#5C4B3B] hover:bg-emerald-100'
                              }`}
                            >
                              {formatRupiah(opt.value)}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="p-3.5 rounded-xl bg-sky-50 border-2 border-sky-200 text-xs text-sky-950 leading-relaxed">
                        Koneksi menggunakan <strong>PeerJS WebRTC Peer-to-Peer</strong> tanpa perlu setup server atau API key. Buat room lalu bagikan <strong>Kode Room 5 karakter</strong> ke HP anggota keluarga lain!
                      </div>

                      <button
                        type="button"
                        disabled={onlineState.status === 'connecting'}
                        onClick={() => {
                          void soundEngine.unlockAndConfirm();
                          onCreateOnlineRoom(
                            {
                              ...onlineProfile,
                              name: onlineProfile.name.trim() || 'Host',
                            },
                            startingMoney
                          );
                        }}
                        className="cartoon-btn w-full py-3 px-5 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:bg-slate-300 text-white font-display text-base font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                      >
                        {onlineState.status === 'connecting' ? (
                          <>
                            <Loader2 className="w-5 h-5 animate-spin" />
                            <span>Membuat Room...</span>
                          </>
                        ) : (
                          <>
                            <PlusCircle className="w-5 h-5" />
                            <span>Buat Room Online</span>
                          </>
                        )}
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div>
                        <label
                          htmlFor="join-room-code"
                          className="block text-xs font-bold text-[#5C4B3B] mb-1"
                        >
                          Masukkan Kode Room (5 Karakter)
                        </label>
                        <input
                          id="join-room-code"
                          type="text"
                          maxLength={5}
                          value={joinCode}
                          onChange={(e) =>
                            setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))
                          }
                          placeholder="Contoh: K9M4P"
                          className="w-full px-4 py-3 rounded-xl border-2 border-[#2B2118] bg-[#FFFDF9] font-display text-xl font-bold tracking-[0.25em] text-center uppercase text-[#2B2118] focus:outline-none focus:ring-2 focus:ring-emerald-400"
                        />
                      </div>

                      <button
                        type="button"
                        disabled={
                          joinCode.trim().length < 5 ||
                          onlineState.status === 'connecting'
                        }
                        onClick={() => {
                          void soundEngine.unlockAndConfirm();
                          onJoinOnlineRoom(joinCode.trim().toUpperCase(), {
                            ...onlineProfile,
                            name: onlineProfile.name.trim() || 'Pemain',
                          });
                        }}
                        className="cartoon-btn w-full py-3 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 disabled:text-slate-500 text-white font-display text-base font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
                      >
                        {onlineState.status === 'connecting' ? (
                          <>
                            <Loader2 className="w-5 h-5 animate-spin" />
                            <span>Menghubungkan ke Room...</span>
                          </>
                        ) : (
                          <>
                            <LogIn className="w-5 h-5" />
                            <span>Gabung Room</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </>
              ) : (
                /* Active Waiting Room (Host or Client) */
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#FFF4E0] border-2 border-[#2B2118] rounded-2xl p-4">
                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-wider text-[#6B5847]">
                        Kode Room Online
                      </div>
                      <div className="font-display text-3xl font-bold tracking-[0.2em] text-sky-700">
                        {onlineState.roomCode}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyCode}
                      className="cartoon-btn px-4 py-2 rounded-xl bg-white hover:bg-amber-50 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      {copied ? (
                        <>
                          <Check className="w-4 h-4 text-emerald-600" />
                          <span>Tersalin!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-4 h-4 text-sky-700" />
                          <span>Salin Kode</span>
                        </>
                      )}
                    </button>
                  </div>

                  {/* Connected Players List */}
                  <div>
                    <div className="flex items-center justify-between text-xs font-bold text-[#5C4B3B] mb-2">
                      <span>
                        Pemain di Room ({onlineState.members.length}/4)
                      </span>
                      <span className="text-emerald-700">
                        {onlineState.role === 'host'
                          ? 'Kamu Host'
                          : 'Terhubung ke Host'}
                      </span>
                    </div>

                    <div className="space-y-2">
                      {onlineState.members.map((member) => {
                        const cMeta =
                          CHARACTER_LIST.find((c) => c.id === member.character) ||
                          CHARACTER_LIST[0];
                        return (
                          <div
                            key={member.peerId}
                            className="flex items-center justify-between p-2.5 rounded-xl border-2 border-[#EADBC4] bg-[#FFFDF8]"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div
                                className="w-10 h-10 rounded-full bg-amber-50/70 flex items-center justify-center p-1 shrink-0"
                                style={{ border: `2.5px solid ${member.color}` }}
                              >
                                <SpriteAnimator
                                  src={cMeta.spriteUrl}
                                  alt={cMeta.defaultName}
                                  aspectRatio={cMeta.aspectRatio}
                                  animate={false}
                                  className="h-full"
                                />
                              </div>
                              <div className="min-w-0">
                                <div className="font-bold text-sm text-[#2B2118] truncate">
                                  {member.name}
                                  {member.playerId === onlineState.localPlayerId &&
                                    ' (Kamu)'}
                                </div>
                                <div className="text-[11px] text-[#6B5847]">
                                  {cMeta.defaultName}
                                  {member.isHost ? ' · Host Room' : ''}
                                </div>
                              </div>
                            </div>

                            <span
                              className="w-3.5 h-3.5 rounded-full border border-[#2B2118] shrink-0"
                              style={{ backgroundColor: member.color }}
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                    {onlineState.role === 'host' ? (
                      <button
                        type="button"
                        disabled={onlineState.members.length < 2}
                        onClick={() => {
                          void soundEngine.unlockAndConfirm();
                          onStartOnlineGame();
                        }}
                        className="cartoon-btn flex-1 py-3 px-5 rounded-xl bg-orange-500 hover:bg-orange-600 disabled:bg-slate-300 disabled:text-slate-500 text-white font-display text-base font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
                      >
                        <Play className="w-5 h-5 fill-current" />
                        <span>
                          {onlineState.members.length < 2
                            ? 'Menunggu Minimal 2 Pemain...'
                            : `Mulai Game (${onlineState.members.length} Pemain)!`}
                        </span>
                      </button>
                    ) : (
                      <div className="flex-1 py-3 px-4 rounded-xl bg-sky-50 border-2 border-sky-300 text-sky-900 text-xs sm:text-sm font-bold text-center">
                        Menunggu Host memulai permainan...
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={onLeaveOnlineRoom}
                      className="cartoon-btn py-3 px-4 rounded-xl bg-white hover:bg-rose-50 text-rose-700 text-xs sm:text-sm font-extrabold cursor-pointer"
                    >
                      Keluar Room
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Developer Identity Footer */}
        <footer className="mt-6 pt-3 border-t-2 border-[#EADBC4] text-center text-xs sm:text-sm font-bold text-[#6B5847]">
          Pengembang Gim: <span className="text-[#2B2118] font-extrabold">Irham Halik</span>
        </footer>
      </div>
    </div>
  );
};

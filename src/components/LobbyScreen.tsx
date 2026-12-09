import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CHARACTER_LIST } from '../data/gameData';
import { CharacterId } from '../types/game';
import { formatRupiah } from '../utils/format';
import {
  DiscoveredRoomInfo,
  OnlineLobbyMember,
  PlayMode,
  RoomScanHandle,
  scanActiveRooms,
} from '../utils/multiplayer';
import { soundEngine } from '../utils/sound';
import { PaperCutout } from './PaperCutout';
import {
  Play,
  Users,
  Coins,
  ShieldAlert,
  Wifi,
  Smartphone,
  LogIn,
  PlusCircle,
  Loader2,
  XCircle,
  Maximize2,
  RefreshCw,
} from 'lucide-react';

export interface PlayerSetupConfig {
  name: string;
  character: CharacterId;
  color: string;
  colorName: string;
}

export interface OnlineSessionInfo {
  role: 'host' | 'client' | null;
  slotId: number | null;
  roomName: string;
  status: 'idle' | 'connecting' | 'waiting' | 'connected' | 'error';
  errorMsg?: string;
  members: OnlineLobbyMember[];
  localPlayerId: number | null;
  assignedCharacter?: CharacterId;
}

interface LobbyScreenProps {
  onlineState: OnlineSessionInfo;
  onStartLocalGame: (players: PlayerSetupConfig[], startingMoney: number) => void;
  onCreateOnlineRoom: (
    hostProfile: PlayerSetupConfig,
    roomName: string,
    startingMoney: number
  ) => void;
  onJoinOnlineRoom: (
    room: DiscoveredRoomInfo,
    profile: PlayerSetupConfig
  ) => void;
  onCancelJoinOnlineRoom: () => void;
  onUpdateOnlineProfile: (profile: PlayerSetupConfig) => void;
  onStartOnlineGame: () => void;
  onLeaveOnlineRoom: () => void;
  isNonLaptop?: boolean;
  isFullscreen?: boolean;
  supportsFullscreen?: boolean;
  onEnterFullscreen?: () => void;
}

export function sanitizePlayerName(raw: string): string {
  return raw.replace(/[^a-zA-Z\s]/g, '').slice(0, 12);
}

const DEFAULT_SETUPS: PlayerSetupConfig[] = CHARACTER_LIST.map((c) => ({
  name: c.defaultName,
  character: c.id,
  color: c.color,
  colorName: c.colorName,
}));

const STARTING_MONEY_OPTIONS = [
  { value: 750000 },
  { value: 1000000 },
  { value: 1500000 },
];

export const LobbyScreen: React.FC<LobbyScreenProps> = ({
  onlineState,
  onStartLocalGame,
  onCreateOnlineRoom,
  onJoinOnlineRoom,
  onCancelJoinOnlineRoom,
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

  // Online form & auto-discovery scanner state
  const [onlineAction, setOnlineAction] = useState<'host' | 'join'>('host');
  const [onlineProfile, setOnlineProfile] = useState<PlayerSetupConfig>({
    name: CHARACTER_LIST[0].defaultName,
    character: CHARACTER_LIST[0].id,
    color: CHARACTER_LIST[0].color,
    colorName: CHARACTER_LIST[0].colorName,
  });
  const [roomNameInput, setRoomNameInput] = useState<string>(
    `Rumah ${CHARACTER_LIST[0].defaultName}`
  );
  const [roomNameEdited, setRoomNameEdited] = useState<boolean>(false);

  const [discoveredRooms, setDiscoveredRooms] = useState<DiscoveredRoomInfo[]>(
    []
  );
  const [isScanningRooms, setIsScanningRooms] = useState<boolean>(false);
  const [hasScannedOnce, setHasScannedOnce] = useState<boolean>(false);
  const scanHandleRef = useRef<RoomScanHandle | null>(null);

  const stopRoomScan = useCallback(() => {
    if (scanHandleRef.current) {
      scanHandleRef.current.cancel();
      scanHandleRef.current = null;
    }
    setIsScanningRooms(false);
  }, []);

  const triggerRoomScan = useCallback(() => {
    stopRoomScan();
    setDiscoveredRooms([]);
    setIsScanningRooms(true);
    const handle = scanActiveRooms((room) => {
      setDiscoveredRooms((prev) => {
        const next = prev.filter((r) => r.slotId !== room.slotId);
        next.push(room);
        return next.sort((a, b) => a.slotId - b.slotId);
      });
    });
    scanHandleRef.current = handle;
    void handle.promise.finally(() => {
      if (scanHandleRef.current === handle) {
        scanHandleRef.current = null;
        setIsScanningRooms(false);
        setHasScannedOnce(true);
      }
    });
  }, [stopRoomScan]);

  useEffect(() => {
    if (
      playMode === 'online' &&
      onlineAction === 'join' &&
      onlineState.role === null &&
      onlineState.status !== 'connecting'
    ) {
      triggerRoomScan();
    } else {
      stopRoomScan();
    }
    return () => {
      stopRoomScan();
    };
  }, [
    onlineAction,
    onlineState.role,
    onlineState.status,
    playMode,
    stopRoomScan,
    triggerRoomScan,
  ]);

  // Keep local profile character synced when Host resolves duplicate character on join/update
  useEffect(() => {
    if (onlineState.role !== 'client' || onlineState.localPlayerId === null) {
      return;
    }
    const me = onlineState.members.find(
      (m) => m.playerId === onlineState.localPlayerId
    );
    const targetCharId = me?.character || onlineState.assignedCharacter;
    if (!targetCharId) return;
    setOnlineProfile((prev) => {
      if (prev.character === targetCharId) return prev;
      const meta =
        CHARACTER_LIST.find((c) => c.id === targetCharId) || CHARACTER_LIST[0];
      return {
        ...prev,
        character: meta.id,
        color: meta.color,
        colorName: meta.colorName,
      };
    });
  }, [
    onlineState.assignedCharacter,
    onlineState.localPlayerId,
    onlineState.members,
    onlineState.role,
  ]);

  const updatePlayerName = (index: number, rawName: string) => {
    const clean = sanitizePlayerName(rawName);
    setSetups((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, name: clean } : item))
    );
  };

  const updatePlayerCharacter = (index: number, charId: CharacterId) => {
    const meta = CHARACTER_LIST.find((c) => c.id === charId) || CHARACTER_LIST[0];
    setSetups((prev) =>
      prev.map((item, idx) =>
        idx === index
          ? {
              ...item,
              character: meta.id,
              color: meta.color,
              colorName: meta.colorName,
            }
          : item
      )
    );
  };

  const updateOnlineName = (rawName: string) => {
    const clean = sanitizePlayerName(rawName);
    const updated = { ...onlineProfile, name: clean };
    setOnlineProfile(updated);
    if (!roomNameEdited) {
      const fallback =
        CHARACTER_LIST.find((c) => c.id === updated.character)?.defaultName ||
        'Keluarga';
      setRoomNameInput(`Rumah ${clean.trim() || fallback}`);
    }
    if (onlineState.status === 'waiting' || onlineState.status === 'connected') {
      onUpdateOnlineProfile(updated);
    }
  };

  const updateOnlineCharacter = (charId: CharacterId) => {
    const meta = CHARACTER_LIST.find((c) => c.id === charId) || CHARACTER_LIST[0];
    const updated: PlayerSetupConfig = {
      ...onlineProfile,
      character: meta.id,
      color: meta.color,
      colorName: meta.colorName,
    };
    setOnlineProfile(updated);
    if (onlineState.status === 'waiting' || onlineState.status === 'connected') {
      onUpdateOnlineProfile(updated);
    }
  };

  const handleStartLocal = (e: React.FormEvent) => {
    e.preventDefault();
    void soundEngine.unlockAndConfirm();
    const activeSetups = setups.slice(0, playerCount).map((p) => {
      const charMeta =
        CHARACTER_LIST.find((c) => c.id === p.character) || CHARACTER_LIST[0];
      return {
        ...p,
        name: sanitizePlayerName(p.name).trim() || charMeta.defaultName,
        color: charMeta.color,
        colorName: charMeta.colorName,
      };
    });
    onStartLocalGame(activeSetups, startingMoney);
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
    <div className="w-full h-full bg-[#FFF8EB] text-[#2B2118] overflow-y-auto px-[2.8cqw] py-[2.2cqh] flex flex-col justify-between select-none">
      <div className="w-full max-w-[94cqw] mx-auto flex flex-col gap-[1.8cqh] my-auto">
        {isNonLaptop && supportsFullscreen && !isFullscreen && onEnterFullscreen && (
          <div className="max-w-[52cqw] mx-auto w-full">
            <button
              type="button"
              onClick={onEnterFullscreen}
              className="cartoon-btn w-full py-[0.8cqh] px-[1.4cqw] rounded-[1cqw] bg-amber-300 hover:bg-amber-400 text-[#2B2118] font-extrabold inline-flex items-center justify-center gap-[0.6cqw] cursor-pointer"
              style={{ fontSize: 'clamp(9px, 1.15cqw, 14px)' }}
            >
              <Maximize2 className="w-[1.3cqw] h-[1.3cqw] shrink-0" />
              <span>Aktifkan Mode Layar Penuh</span>
            </button>
          </div>
        )}

        {/* Hero Title Banner */}
        <div className="text-center">
          <h1
            className="font-bold tracking-tight text-[#2B2118] leading-tight"
            style={{ fontSize: 'clamp(16px, 2.9cqw, 40px)', textWrap: 'balance' }}
          >
            MONOPOLI : <span className="text-orange-600">DRAMA KELUARGA</span>
          </h1>
        </div>

        {/* Mode Switcher */}
        <div className="w-[min(42cqw,460px)] mx-auto">
          <div className="cartoon-box bg-white rounded-[1.2cqw] p-[0.45cqw] grid grid-cols-2 gap-[0.5cqw]">
            <button
              type="button"
              onClick={() => handleSwitchMode('local')}
              className={`py-[0.85cqh] px-[1cqw] rounded-[0.85cqw] font-display font-bold inline-flex items-center justify-center gap-[0.55cqw] transition-colors cursor-pointer whitespace-nowrap ${
                playMode === 'local'
                  ? 'bg-orange-500 text-white shadow-sm'
                  : 'text-[#5C4B3B] hover:bg-amber-50'
              }`}
              style={{ fontSize: 'clamp(9px, 1.25cqw, 16px)' }}
            >
              <Smartphone className="w-[1.3cqw] h-[1.3cqw] shrink-0" />
              <span>Offline (Pass &amp; Play)</span>
            </button>
            <button
              type="button"
              onClick={() => handleSwitchMode('online')}
              className={`py-[0.85cqh] px-[1cqw] rounded-[0.85cqw] font-display font-bold inline-flex items-center justify-center gap-[0.55cqw] transition-colors cursor-pointer whitespace-nowrap ${
                playMode === 'online'
                  ? 'bg-sky-600 text-white shadow-sm'
                  : 'text-[#5C4B3B] hover:bg-sky-50'
              }`}
              style={{ fontSize: 'clamp(9px, 1.25cqw, 16px)' }}
            >
              <Wifi className="w-[1.3cqw] h-[1.3cqw] shrink-0" />
              <span>Online Lintas HP</span>
            </button>
          </div>
        </div>

        {/* MODE 1: PASS & PLAY LOCAL */}
        {playMode === 'local' && (
          <form onSubmit={handleStartLocal} className="space-y-[1.8cqh]">
            {/* Top Game Settings Bar */}
            <div className="cartoon-box bg-white rounded-[1.3cqw] px-[1.6cqw] py-[1.2cqh] flex items-center justify-between gap-[1.5cqw]">
              <div className="flex items-center gap-[0.9cqw]">
                <div
                  className="flex items-center gap-[0.45cqw] font-bold text-[#2B2118] whitespace-nowrap"
                  style={{ fontSize: 'clamp(9px, 1.15cqw, 15px)' }}
                >
                  <Users className="w-[1.3cqw] h-[1.3cqw] text-orange-600 shrink-0" />
                  <span>Jumlah Pemain</span>
                </div>
                <div className="flex items-center gap-[0.35cqw] bg-[#FFF4E0] p-[0.3cqw] rounded-[0.8cqw] border-[1.5px] border-[#2B2118]">
                  {[2, 3, 4].map((count) => (
                    <button
                      key={count}
                      type="button"
                      onClick={() => setPlayerCount(count)}
                      className={`px-[0.9cqw] py-[0.45cqh] rounded-[0.6cqw] font-bold transition-colors whitespace-nowrap cursor-pointer ${
                        playerCount === count
                          ? 'bg-orange-500 text-white shadow-sm'
                          : 'text-[#5C4B3B] hover:bg-orange-100'
                      }`}
                      style={{ fontSize: 'clamp(8px, 1.1cqw, 14px)' }}
                    >
                      {count} Pemain
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-[0.9cqw]">
                <div
                  className="flex items-center gap-[0.45cqw] font-bold text-[#2B2118] whitespace-nowrap"
                  style={{ fontSize: 'clamp(9px, 1.15cqw, 15px)' }}
                >
                  <Coins className="w-[1.3cqw] h-[1.3cqw] text-emerald-600 shrink-0" />
                  <span>Modal Awal</span>
                </div>
                <div className="flex items-center gap-[0.35cqw] bg-[#FFF4E0] p-[0.3cqw] rounded-[0.8cqw] border-[1.5px] border-[#2B2118]">
                  {STARTING_MONEY_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setStartingMoney(opt.value)}
                      className={`px-[0.9cqw] py-[0.45cqh] rounded-[0.6cqw] font-bold transition-colors whitespace-nowrap cursor-pointer tabular-nums ${
                        startingMoney === opt.value
                          ? 'bg-emerald-600 text-white shadow-sm'
                          : 'text-[#5C4B3B] hover:bg-emerald-100'
                      }`}
                      style={{ fontSize: 'clamp(8px, 1.1cqw, 14px)' }}
                    >
                      {formatRupiah(opt.value)}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Player Cards Grid */}
            <div
              className={`grid gap-[1.3cqw] ${
                playerCount === 2
                  ? 'grid-cols-2 max-w-[54cqw] mx-auto'
                  : playerCount === 3
                  ? 'grid-cols-3 max-w-[76cqw] mx-auto'
                  : 'grid-cols-4'
              }`}
            >
              {setups.slice(0, playerCount).map((player, idx) => {
                const charMeta =
                  CHARACTER_LIST.find((c) => c.id === player.character) ||
                  CHARACTER_LIST[0];

                return (
                  <div
                    key={idx}
                    className="cartoon-box bg-white rounded-[1.4cqw] p-[1.3cqw] flex flex-col gap-[1.2cqh]"
                  >
                    {/* Header: Player index + fixed character identity color indicator */}
                    <div className="flex items-center justify-between border-b border-[#F3E6D0] pb-[0.7cqh]">
                      <span
                        className="font-extrabold uppercase tracking-wider text-[#7A6652]"
                        style={{ fontSize: 'clamp(8px, 1cqw, 12px)' }}
                      >
                        Pemain {idx + 1}
                      </span>
                      <span
                        className="font-bold inline-flex items-center gap-[0.35cqw] text-[#5C4B3B]"
                        style={{ fontSize: 'clamp(8px, 0.95cqw, 12px)' }}
                      >
                        <span
                          className="w-[0.85cqw] h-[0.85cqw] rounded-full border border-[#2B2118]"
                          style={{ backgroundColor: charMeta.color }}
                        />
                        <span>{charMeta.colorName}</span>
                      </span>
                    </div>

                    {/* Static Paper Cut-Out Avatar + Character Role */}
                    <div className="flex items-center gap-[0.9cqw]">
                      <div
                        className="w-[4.8cqw] h-[4.8cqw] rounded-full bg-amber-50/70 flex items-center justify-center p-[0.4cqw] shrink-0 overflow-hidden"
                        style={{
                          border: `2.5px solid ${charMeta.color}`,
                          boxShadow: '0 0.35cqh 0 #2B2118',
                        }}
                      >
                        <PaperCutout
                          src={charMeta.spriteUrl}
                          alt={charMeta.defaultName}
                          className="w-full h-full"
                          withShadow={false}
                          fallbackLabel={charMeta.defaultName}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div
                          className="font-bold text-[#2B2118] truncate"
                          style={{ fontSize: 'clamp(10px, 1.25cqw, 16px)' }}
                        >
                          {charMeta.defaultName}
                        </div>
                        <div
                          className="text-[#6B5847] leading-snug line-clamp-2"
                          style={{ fontSize: 'clamp(8px, 0.95cqw, 12px)' }}
                        >
                          {charMeta.tagline}
                        </div>
                      </div>
                    </div>

                    {/* Strict Alphabet-Only Name Input (max 12 chars) */}
                    <div>
                      <label
                        htmlFor={`player-name-${idx}`}
                        className="block font-bold text-[#5C4B3B] mb-[0.4cqh]"
                        style={{ fontSize: 'clamp(8px, 0.95cqw, 12px)' }}
                      >
                        Nama (Maks. 12 Huruf)
                      </label>
                      <input
                        id={`player-name-${idx}`}
                        type="text"
                        maxLength={12}
                        value={player.name}
                        onChange={(e) => updatePlayerName(idx, e.target.value)}
                        placeholder={charMeta.defaultName}
                        className="w-full px-[0.8cqw] py-[0.7cqh] rounded-[0.8cqw] border-[1.5px] border-[#2B2118] bg-[#FFFDF9] font-bold text-[#2B2118] focus:outline-none focus:ring-2 focus:ring-orange-400"
                        style={{ fontSize: 'clamp(9px, 1.1cqw, 14px)' }}
                      />
                    </div>

                    {/* Character Selection (Auto-Sets Built-in Color) */}
                    <div>
                      <span
                        className="block font-bold text-[#5C4B3B] mb-[0.5cqh]"
                        style={{ fontSize: 'clamp(8px, 0.95cqw, 12px)' }}
                      >
                        Pilih Karakter
                      </span>
                      <div className="grid grid-cols-4 gap-[0.45cqw]">
                        {CHARACTER_LIST.map((charOpt) => {
                          const selected = player.character === charOpt.id;
                          return (
                            <button
                              key={charOpt.id}
                              type="button"
                              onClick={() => updatePlayerCharacter(idx, charOpt.id)}
                              className={`flex flex-col items-center p-[0.45cqw] rounded-[0.8cqw] border-[1.5px] transition-all cursor-pointer ${
                                selected
                                  ? 'bg-amber-100 border-[#2B2118] shadow-[0_0.25cqh_0_#2B2118]'
                                  : 'bg-white border-transparent hover:border-[#D5C3AA]'
                              }`}
                              title={`${charOpt.defaultName} (${charOpt.colorName})`}
                            >
                              <div className="w-[3cqw] h-[3cqw] flex items-center justify-center">
                                <PaperCutout
                                  src={charOpt.spriteUrl}
                                  alt={charOpt.defaultName}
                                  className="w-full h-full"
                                  withShadow={false}
                                />
                              </div>
                              <span
                                className="font-bold text-[#2B2118] mt-[0.2cqh] truncate max-w-full"
                                style={{ fontSize: 'clamp(7px, 0.85cqw, 11px)' }}
                              >
                                {charOpt.defaultName}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Bottom CTA Row */}
            <div className="flex items-center justify-between gap-[1.5cqw] pt-[0.5cqh]">
              <div
                className="flex items-center gap-[1.8cqw] text-[#5C4B3B] font-medium"
                style={{ fontSize: 'clamp(9px, 1.1cqw, 14px)' }}
              >
                <span className="inline-flex items-center gap-[0.45cqw]">
                  <Coins className="w-[1.3cqw] h-[1.3cqw] text-emerald-600" />
                  Lewat Start +Rp 200.000
                </span>
                <span className="inline-flex items-center gap-[0.45cqw]">
                  <ShieldAlert className="w-[1.3cqw] h-[1.3cqw] text-rose-600" />
                  4 Perangkap Jalan Usil
                </span>
              </div>

              <button
                type="submit"
                className="cartoon-btn px-[2.8cqw] py-[1.2cqh] rounded-[1.2cqw] bg-orange-500 hover:bg-orange-600 text-white font-display font-bold tracking-wide inline-flex items-center justify-center gap-[0.7cqw] cursor-pointer whitespace-nowrap shrink-0"
                style={{ fontSize: 'clamp(11px, 1.5cqw, 20px)' }}
              >
                <Play className="w-[1.4cqw] h-[1.4cqw] fill-current" />
                <span>Mulai Bermain!</span>
              </button>
            </div>
          </form>
        )}

        {/* MODE 2: ONLINE LINTAS PERANGKAT (PEERJS WEBRTC) */}
        {playMode === 'online' && (
          <div className="max-w-[74cqw] w-full mx-auto grid grid-cols-[26cqw_minmax(0,1fr)] gap-[1.6cqw] items-start">
            {/* Left: Profil Karakter Sendiri */}
            <div className="cartoon-box bg-white rounded-[1.4cqw] p-[1.5cqw] space-y-[1.4cqh]">
              <div className="border-b border-[#F3E6D0] pb-[0.8cqh]">
                <h2
                  className="font-display font-bold text-[#2B2118]"
                  style={{ fontSize: 'clamp(11px, 1.45cqw, 18px)' }}
                >
                  Profil Pemainmu
                </h2>
                <p
                  className="text-[#6B5847]"
                  style={{ fontSize: 'clamp(8px, 1cqw, 12px)' }}
                >
                  Atur nama &amp; karakter sebelum masuk room.
                </p>
              </div>

              <div className="flex items-center gap-[1cqw]">
                <div
                  className="w-[5cqw] h-[5cqw] rounded-full bg-amber-50/70 flex items-center justify-center p-[0.4cqw] shrink-0 overflow-hidden"
                  style={{
                    border: `2.5px solid ${onlineCharMeta.color}`,
                    boxShadow: '0 0.35cqh 0 #2B2118',
                  }}
                >
                  <PaperCutout
                    src={onlineCharMeta.spriteUrl}
                    alt={onlineCharMeta.defaultName}
                    className="w-full h-full"
                    withShadow={false}
                    fallbackLabel={onlineCharMeta.defaultName}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div
                    className="font-bold text-[#2B2118] flex items-center gap-[0.4cqw]"
                    style={{ fontSize: 'clamp(10px, 1.25cqw, 16px)' }}
                  >
                    <span>{onlineCharMeta.defaultName}</span>
                    <span
                      className="w-[0.8cqw] h-[0.8cqw] rounded-full border border-[#2B2118]"
                      style={{ backgroundColor: onlineCharMeta.color }}
                    />
                  </div>
                  <div
                    className="text-[#6B5847]"
                    style={{ fontSize: 'clamp(8px, 0.95cqw, 12px)' }}
                  >
                    {onlineCharMeta.tagline}
                  </div>
                </div>
              </div>

              <div>
                <label
                  htmlFor="online-player-name"
                  className="block font-bold text-[#5C4B3B] mb-[0.4cqh]"
                  style={{ fontSize: 'clamp(8px, 0.95cqw, 12px)' }}
                >
                  Nama (Maks. 12 Huruf)
                </label>
                <input
                  id="online-player-name"
                  type="text"
                  maxLength={12}
                  value={onlineProfile.name}
                  onChange={(e) => updateOnlineName(e.target.value)}
                  placeholder={onlineCharMeta.defaultName}
                  className="w-full px-[0.9cqw] py-[0.8cqh] rounded-[0.8cqw] border-[1.5px] border-[#2B2118] bg-[#FFFDF9] font-bold text-[#2B2118] focus:outline-none focus:ring-2 focus:ring-sky-400"
                  style={{ fontSize: 'clamp(9px, 1.15cqw, 14px)' }}
                />
              </div>

              <div>
                <span
                  className="block font-bold text-[#5C4B3B] mb-[0.5cqh]"
                  style={{ fontSize: 'clamp(8px, 0.95cqw, 12px)' }}
                >
                  Pilih Karakter
                </span>
                <div className="grid grid-cols-4 gap-[0.45cqw]">
                  {CHARACTER_LIST.map((charOpt) => {
                    const selected = onlineProfile.character === charOpt.id;
                    const takenByOther =
                      onlineState.role !== null &&
                      onlineState.members.some(
                        (m) =>
                          m.character === charOpt.id &&
                          m.playerId !== onlineState.localPlayerId
                      );
                    return (
                      <button
                        key={charOpt.id}
                        type="button"
                        disabled={takenByOther}
                        onClick={() => updateOnlineCharacter(charOpt.id)}
                        className={`flex flex-col items-center p-[0.45cqw] rounded-[0.8cqw] border-[1.5px] transition-all ${
                          takenByOther
                            ? 'bg-slate-100 border-transparent opacity-45 cursor-not-allowed'
                            : selected
                            ? 'bg-sky-100 border-[#2B2118] shadow-[0_0.25cqh_0_#2B2118] cursor-pointer'
                            : 'bg-white border-transparent hover:border-[#D5C3AA] cursor-pointer'
                        }`}
                        title={
                          takenByOther
                            ? `${charOpt.defaultName} sudah dipakai pemain lain`
                            : charOpt.defaultName
                        }
                      >
                        <div className="w-[3cqw] h-[3cqw] flex items-center justify-center">
                          <PaperCutout
                            src={charOpt.spriteUrl}
                            alt={charOpt.defaultName}
                            className="w-full h-full"
                            withShadow={false}
                          />
                        </div>
                        <span
                          className="font-bold text-[#2B2118] mt-[0.2cqh] truncate max-w-full"
                          style={{ fontSize: 'clamp(7px, 0.85cqw, 11px)' }}
                        >
                          {takenByOther ? 'Dipakai' : charOpt.defaultName}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Right: Buat Room / Gabung Room */}
            <div className="cartoon-box bg-white rounded-[1.4cqw] p-[1.6cqw] space-y-[1.4cqh]">
              {onlineState.role === null ? (
                <>
                  <div className="grid grid-cols-2 gap-[0.6cqw] bg-[#FFF4E0] p-[0.35cqw] rounded-[0.9cqw] border-[1.5px] border-[#2B2118]">
                    <button
                      type="button"
                      onClick={() => setOnlineAction('host')}
                      className={`py-[0.8cqh] px-[1cqw] rounded-[0.65cqw] font-bold inline-flex items-center justify-center gap-[0.5cqw] cursor-pointer ${
                        onlineAction === 'host'
                          ? 'bg-sky-600 text-white shadow-sm'
                          : 'text-[#5C4B3B] hover:bg-sky-50'
                      }`}
                      style={{ fontSize: 'clamp(9px, 1.15cqw, 14px)' }}
                    >
                      <PlusCircle className="w-[1.2cqw] h-[1.2cqw]" />
                      <span>Buat Room (Host)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setOnlineAction('join')}
                      className={`py-[0.8cqh] px-[1cqw] rounded-[0.65cqw] font-bold inline-flex items-center justify-center gap-[0.5cqw] cursor-pointer ${
                        onlineAction === 'join'
                          ? 'bg-emerald-600 text-white shadow-sm'
                          : 'text-[#5C4B3B] hover:bg-emerald-50'
                      }`}
                      style={{ fontSize: 'clamp(9px, 1.15cqw, 14px)' }}
                    >
                      <LogIn className="w-[1.2cqw] h-[1.2cqw]" />
                      <span>Gabung Room</span>
                    </button>
                  </div>

                  {onlineState.status === 'error' && onlineState.errorMsg && (
                    <div
                      className="p-[1cqw] rounded-[0.8cqw] bg-rose-50 border-[1.5px] border-rose-400 text-rose-800 font-bold flex items-center gap-[0.6cqw]"
                      style={{ fontSize: 'clamp(8px, 1.05cqw, 13px)' }}
                    >
                      <XCircle className="w-[1.3cqw] h-[1.3cqw] shrink-0" />
                      <span>{onlineState.errorMsg}</span>
                    </div>
                  )}

                  {onlineAction === 'host' ? (
                    <div className="space-y-[1.2cqh]">
                      <div>
                        <label
                          htmlFor="host-room-name"
                          className="block font-bold text-[#5C4B3B] mb-[0.45cqh]"
                          style={{ fontSize: 'clamp(8px, 1cqw, 13px)' }}
                        >
                          Nama Room
                        </label>
                        <input
                          id="host-room-name"
                          type="text"
                          maxLength={28}
                          value={roomNameInput}
                          onChange={(e) => {
                            setRoomNameEdited(true);
                            setRoomNameInput(e.target.value);
                          }}
                          placeholder={`Rumah ${
                            sanitizePlayerName(onlineProfile.name).trim() ||
                            onlineCharMeta.defaultName
                          }`}
                          className="w-full px-[0.9cqw] py-[0.8cqh] rounded-[0.8cqw] border-[1.5px] border-[#2B2118] bg-[#FFFDF9] font-bold text-[#2B2118] focus:outline-none focus:ring-2 focus:ring-sky-400"
                          style={{ fontSize: 'clamp(9px, 1.15cqw, 14px)' }}
                        />
                      </div>

                      <div>
                        <span
                          className="block font-bold text-[#5C4B3B] mb-[0.45cqh]"
                          style={{ fontSize: 'clamp(8px, 1cqw, 13px)' }}
                        >
                          Modal Awal Permainan
                        </span>
                        <div className="flex gap-[0.4cqw] bg-[#FFF4E0] p-[0.3cqw] rounded-[0.8cqw] border-[1.5px] border-[#2B2118]">
                          {STARTING_MONEY_OPTIONS.map((opt) => (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() => setStartingMoney(opt.value)}
                              className={`flex-1 px-[0.7cqw] py-[0.55cqh] rounded-[0.6cqw] font-bold cursor-pointer tabular-nums whitespace-nowrap ${
                                startingMoney === opt.value
                                  ? 'bg-emerald-600 text-white'
                                  : 'text-[#5C4B3B] hover:bg-emerald-100'
                              }`}
                              style={{ fontSize: 'clamp(8px, 1.05cqw, 13px)' }}
                            >
                              {formatRupiah(opt.value)}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div
                        className="p-[0.9cqw] rounded-[0.9cqw] bg-sky-50 border border-sky-200 text-sky-950 leading-relaxed"
                        style={{ fontSize: 'clamp(8px, 1cqw, 12px)' }}
                      >
                        Room kamu otomatis tampil di menu{' '}
                        <strong>Daftar Room Aktif</strong> milik keluarga lain tanpa perlu mengetik kode!
                      </div>

                      <button
                        type="button"
                        disabled={onlineState.status === 'connecting'}
                        onClick={() => {
                          void soundEngine.unlockAndConfirm();
                          const cleanName =
                            sanitizePlayerName(onlineProfile.name).trim() ||
                            onlineCharMeta.defaultName;
                          onCreateOnlineRoom(
                            {
                              ...onlineProfile,
                              name: cleanName,
                              color: onlineCharMeta.color,
                              colorName: onlineCharMeta.colorName,
                            },
                            roomNameInput.trim() || `Rumah ${cleanName}`,
                            startingMoney
                          );
                        }}
                        className="cartoon-btn w-full py-[1.05cqh] px-[1.5cqw] rounded-[0.9cqw] bg-sky-600 hover:bg-sky-700 disabled:bg-slate-300 text-white font-display font-bold inline-flex items-center justify-center gap-[0.6cqw] cursor-pointer"
                        style={{ fontSize: 'clamp(10px, 1.3cqw, 17px)' }}
                      >
                        {onlineState.status === 'connecting' ? (
                          <>
                            <Loader2 className="w-[1.4cqw] h-[1.4cqw] animate-spin" />
                            <span>Membuka Slot Room...</span>
                          </>
                        ) : (
                          <>
                            <PlusCircle className="w-[1.4cqw] h-[1.4cqw]" />
                            <span>Buat Room Online</span>
                          </>
                        )}
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-[1.1cqh]">
                      {/* Header Daftar Room Aktif + Tombol Segarkan */}
                      <div className="flex items-center justify-between gap-[0.8cqw]">
                        <div>
                          <div
                            className="font-display font-bold text-[#2B2118]"
                            style={{ fontSize: 'clamp(9px, 1.15cqw, 15px)' }}
                          >
                            Daftar Room Aktif
                          </div>
                          <div
                            className="text-[#6B5847]"
                            style={{ fontSize: 'clamp(7px, 0.9cqw, 11px)' }}
                          >
                            Klik langsung room untuk bergabung bermain.
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={
                            isScanningRooms || onlineState.status === 'connecting'
                          }
                          onClick={() => {
                            void soundEngine.unlockAndConfirm();
                            triggerRoomScan();
                          }}
                          className="cartoon-btn px-[0.95cqw] py-[0.55cqh] rounded-[0.75cqw] bg-amber-100 hover:bg-amber-200 disabled:opacity-60 font-extrabold text-[#2B2118] inline-flex items-center gap-[0.4cqw] cursor-pointer shrink-0"
                          style={{ fontSize: 'clamp(8px, 1cqw, 13px)' }}
                        >
                          <RefreshCw
                            className={`w-[1.1cqw] h-[1.1cqw] ${
                              isScanningRooms ? 'animate-spin text-emerald-700' : ''
                            }`}
                          />
                          <span>
                            {isScanningRooms ? 'Memindai...' : 'Segarkan'}
                          </span>
                        </button>
                      </div>

                      {onlineState.status === 'connecting' ? (
                        <div className="p-[1.3cqw] rounded-[1cqw] bg-emerald-50 border-[1.5px] border-emerald-500 flex items-center justify-between gap-[1cqw]">
                          <div className="flex items-center gap-[0.8cqw] min-w-0">
                            <Loader2 className="w-[1.6cqw] h-[1.6cqw] animate-spin text-emerald-700 shrink-0" />
                            <div className="min-w-0">
                              <div
                                className="font-display font-bold text-emerald-950 truncate"
                                style={{ fontSize: 'clamp(9px, 1.15cqw, 15px)' }}
                              >
                                Menghubungkan ke &ldquo;{onlineState.roomName}&rdquo;...
                              </div>
                              <div
                                className="text-emerald-800"
                                style={{ fontSize: 'clamp(7px, 0.95cqw, 12px)' }}
                              >
                                Menyiapkan jalur WebRTC (batas waktu 8 detik)
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={onCancelJoinOnlineRoom}
                            className="cartoon-btn px-[1.1cqw] py-[0.65cqh] rounded-[0.75cqw] bg-white hover:bg-rose-50 text-rose-700 font-extrabold cursor-pointer shrink-0"
                            style={{ fontSize: 'clamp(8px, 1.05cqw, 13px)' }}
                          >
                            Batal
                          </button>
                        </div>
                      ) : (
                        <div className="max-h-[27cqh] overflow-y-auto space-y-[0.75cqh] pr-[0.2cqw]">
                          {isScanningRooms && discoveredRooms.length === 0 ? (
                            <div className="py-[3.5cqh] px-[1.2cqw] rounded-[1cqw] bg-[#FFF8EB] border border-[#EADBC4] flex flex-col items-center justify-center gap-[0.8cqh] text-center">
                              <Loader2 className="w-[2cqw] h-[2cqw] animate-spin text-emerald-600" />
                              <span
                                className="font-bold text-[#5C4B3B]"
                                style={{ fontSize: 'clamp(8px, 1.05cqw, 13px)' }}
                              >
                                Mencari room keluarga aktif di jaringan...
                              </span>
                            </div>
                          ) : discoveredRooms.length === 0 && hasScannedOnce ? (
                            <div className="py-[3cqh] px-[1.2cqw] rounded-[1cqw] bg-[#FFF8EB] border border-dashed border-[#D5C3AA] text-center space-y-[0.6cqh]">
                              <div
                                className="font-display font-bold text-[#2B2118]"
                                style={{ fontSize: 'clamp(9px, 1.15cqw, 14px)' }}
                              >
                                Belum ada room aktif yang ditemukan
                              </div>
                              <p
                                className="text-[#6B5847]"
                                style={{ fontSize: 'clamp(8px, 0.95cqw, 12px)' }}
                              >
                                Pastikan salah satu pemain sudah menekan &ldquo;Buat Room (Host)&rdquo;, lalu tekan <strong>Segarkan</strong>.
                              </p>
                            </div>
                          ) : (
                            discoveredRooms.map((room) => {
                              const isFull = room.playerCount >= room.maxPlayers;
                              const disabled = isFull || room.isPlaying;
                              return (
                                <div
                                  key={room.slotId}
                                  className="flex items-center justify-between gap-[1cqw] px-[1.1cqw] py-[0.85cqh] rounded-[0.95cqw] border-[1.5px] border-[#2B2118] bg-[#FFFDF8] shadow-[0_0.25cqh_0_#2B2118]"
                                >
                                  <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-[0.5cqw]">
                                      <span
                                        className="font-display font-bold text-[#2B2118] truncate"
                                        style={{
                                          fontSize: 'clamp(9px, 1.2cqw, 15px)',
                                        }}
                                      >
                                        {room.roomName}
                                      </span>
                                      <span
                                        className="px-[0.45cqw] py-[0.1cqh] rounded-[0.4cqw] bg-sky-100 text-sky-800 font-extrabold shrink-0"
                                        style={{
                                          fontSize: 'clamp(7px, 0.85cqw, 11px)',
                                        }}
                                      >
                                        Slot #{room.slotId}
                                      </span>
                                      {room.isPlaying && (
                                        <span
                                          className="px-[0.45cqw] py-[0.1cqh] rounded-[0.4cqw] bg-amber-100 text-amber-800 font-extrabold shrink-0"
                                          style={{
                                            fontSize: 'clamp(7px, 0.85cqw, 11px)',
                                          }}
                                        >
                                          Sedang Main
                                        </span>
                                      )}
                                    </div>
                                    <div
                                      className="text-[#6B5847] font-semibold mt-[0.15cqh] flex items-center gap-[0.7cqw]"
                                      style={{
                                        fontSize: 'clamp(7px, 0.95cqw, 12px)',
                                      }}
                                    >
                                      <span>Host: {room.hostName}</span>
                                      <span>·</span>
                                      <span className="font-extrabold text-emerald-700">
                                        {room.playerCount}/{room.maxPlayers} Pemain
                                      </span>
                                    </div>
                                  </div>

                                  <button
                                    type="button"
                                    disabled={disabled}
                                    onClick={() => {
                                      void soundEngine.unlockAndConfirm();
                                      stopRoomScan();
                                      onJoinOnlineRoom(room, {
                                        ...onlineProfile,
                                        name:
                                          sanitizePlayerName(
                                            onlineProfile.name
                                          ).trim() || onlineCharMeta.defaultName,
                                        color: onlineCharMeta.color,
                                        colorName: onlineCharMeta.colorName,
                                      });
                                    }}
                                    className="cartoon-btn px-[1.2cqw] py-[0.65cqh] rounded-[0.75cqw] bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 disabled:text-slate-500 text-white font-display font-bold inline-flex items-center gap-[0.4cqw] cursor-pointer disabled:cursor-not-allowed shrink-0"
                                    style={{
                                      fontSize: 'clamp(8px, 1.05cqw, 13px)',
                                    }}
                                  >
                                    <LogIn className="w-[1.1cqw] h-[1.1cqw]" />
                                    <span>
                                      {room.isPlaying
                                        ? 'Main'
                                        : isFull
                                        ? 'Penuh'
                                        : 'Gabung'}
                                    </span>
                                  </button>
                                </div>
                              );
                            })
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </>
              ) : (
                /* Active Waiting Room */
                <div className="space-y-[1.2cqh]">
                  {/* Real-time Host Connection Status Pill */}
                  {onlineState.role === 'host' && (
                    <div
                      className={`px-[1.1cqw] py-[0.65cqh] rounded-[0.8cqw] border-[1.5px] flex items-center justify-between gap-[0.8cqw] font-bold ${
                        onlineState.status === 'connecting'
                          ? 'bg-amber-50 border-amber-400 text-amber-900'
                          : 'bg-emerald-50 border-emerald-500 text-emerald-900'
                      }`}
                      style={{ fontSize: 'clamp(8px, 1.02cqw, 13px)' }}
                    >
                      <span className="inline-flex items-center gap-[0.5cqw]">
                        {onlineState.status === 'connecting' ? (
                          <Loader2 className="w-[1.15cqw] h-[1.15cqw] animate-spin text-amber-600 shrink-0" />
                        ) : (
                          <span className="w-[0.75cqw] h-[0.75cqw] min-w-[7px] min-h-[7px] rounded-full bg-emerald-500 animate-pulse shrink-0" />
                        )}
                        <span>
                          {onlineState.status === 'connecting'
                            ? 'Membuka Slot Room...'
                            : 'Room Aktif! Terlihat di Daftar Room'}
                        </span>
                      </span>
                      <span
                        className="text-[#6B5847] font-semibold truncate"
                        style={{ fontSize: 'clamp(7px, 0.9cqw, 11px)' }}
                      >
                        Layar dijaga tetap aktif
                      </span>
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-[1cqw] bg-[#FFF4E0] border-[1.5px] border-[#2B2118] rounded-[1cqw] px-[1.4cqw] py-[0.95cqh]">
                    <div className="min-w-0">
                      <div
                        className="font-bold uppercase tracking-wider text-[#6B5847]"
                        style={{ fontSize: 'clamp(7px, 0.9cqw, 11px)' }}
                      >
                        Room Online · Slot #{onlineState.slotId ?? '-'}
                      </div>
                      <div
                        className="font-display font-bold text-sky-700 truncate"
                        style={{ fontSize: 'clamp(13px, 1.8cqw, 24px)' }}
                      >
                        {onlineState.roomName}
                      </div>
                    </div>
                    <span
                      className="px-[0.9cqw] py-[0.45cqh] rounded-[0.7cqw] bg-white border border-[#2B2118] font-extrabold text-emerald-700 shrink-0"
                      style={{ fontSize: 'clamp(8px, 1.05cqw, 13px)' }}
                    >
                      {onlineState.members.length}/4 Pemain
                    </span>
                  </div>

                  <div>
                    <div
                      className="flex items-center justify-between font-bold text-[#5C4B3B] mb-[0.6cqh]"
                      style={{ fontSize: 'clamp(8px, 1cqw, 13px)' }}
                    >
                      <span>Pemain di Room ({onlineState.members.length}/4)</span>
                      <span className="text-emerald-700">
                        {onlineState.role === 'host'
                          ? 'Kamu Host'
                          : 'Terhubung ke Host'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-[0.7cqw]">
                      {onlineState.members.map((member) => {
                        const cMeta =
                          CHARACTER_LIST.find((c) => c.id === member.character) ||
                          CHARACTER_LIST[0];
                        return (
                          <div
                            key={member.peerId}
                            className="flex items-center justify-between p-[0.7cqw] rounded-[0.9cqw] border border-[#EADBC4] bg-[#FFFDF8]"
                          >
                            <div className="flex items-center gap-[0.7cqw] min-w-0">
                              <div
                                className="w-[2.8cqw] h-[2.8cqw] rounded-full bg-amber-50/70 flex items-center justify-center p-[0.25cqw] shrink-0 overflow-hidden"
                                style={{ border: `2px solid ${member.color}` }}
                              >
                                <PaperCutout
                                  src={cMeta.spriteUrl}
                                  alt={cMeta.defaultName}
                                  className="w-full h-full"
                                  withShadow={false}
                                />
                              </div>
                              <div className="min-w-0">
                                <div
                                  className="font-bold text-[#2B2118] truncate"
                                  style={{ fontSize: 'clamp(8px, 1.05cqw, 14px)' }}
                                >
                                  {member.name}
                                  {member.playerId === onlineState.localPlayerId &&
                                    ' (Kamu)'}
                                </div>
                                <div
                                  className="text-[#6B5847]"
                                  style={{ fontSize: 'clamp(7px, 0.9cqw, 11px)' }}
                                >
                                  {cMeta.defaultName}
                                  {member.isHost ? ' · Host' : ''}
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex gap-[0.8cqw] pt-[0.4cqh]">
                    {onlineState.role === 'host' ? (
                      <button
                        type="button"
                        disabled={
                          onlineState.status === 'connecting' ||
                          onlineState.members.length < 2
                        }
                        onClick={() => {
                          void soundEngine.unlockAndConfirm();
                          onStartOnlineGame();
                        }}
                        className="cartoon-btn flex-1 py-[1cqh] px-[1.4cqw] rounded-[0.9cqw] bg-orange-500 hover:bg-orange-600 disabled:bg-slate-300 disabled:text-slate-500 text-white font-display font-bold inline-flex items-center justify-center gap-[0.5cqw] cursor-pointer disabled:cursor-not-allowed"
                        style={{ fontSize: 'clamp(9px, 1.25cqw, 16px)' }}
                      >
                        <Play className="w-[1.3cqw] h-[1.3cqw] fill-current" />
                        <span>
                          {onlineState.status === 'connecting'
                            ? 'Menyiapkan Room...'
                            : onlineState.members.length < 2
                            ? 'Menunggu Minimal 2 Pemain...'
                            : `Mulai Game (${onlineState.members.length} Pemain)!`}
                        </span>
                      </button>
                    ) : (
                      <div
                        className="flex-1 py-[1cqh] px-[1.2cqw] rounded-[0.9cqw] bg-sky-50 border border-sky-300 text-sky-900 font-bold text-center"
                        style={{ fontSize: 'clamp(9px, 1.1cqw, 14px)' }}
                      >
                        Menunggu Host memulai permainan...
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={onLeaveOnlineRoom}
                      className="cartoon-btn py-[1cqh] px-[1.2cqw] rounded-[0.9cqw] bg-white hover:bg-rose-50 text-rose-700 font-extrabold cursor-pointer"
                      style={{ fontSize: 'clamp(9px, 1.1cqw, 14px)' }}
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
        <footer
          className="pt-[1cqh] border-t border-[#EADBC4] text-center font-bold text-[#6B5847]"
          style={{ fontSize: 'clamp(8px, 1.1cqw, 14px)' }}
        >
          Pengembang Gim: <span className="text-[#2B2118] font-extrabold">Irham Halik</span>
        </footer>
      </div>
    </div>
  );
};

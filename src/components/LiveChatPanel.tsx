import React, { useEffect, useRef, useState } from 'react';
import { ChatMessage, Player } from '../types/game';
import { SendHorizontal, MessageCircle, ChevronUp, ChevronDown } from 'lucide-react';

export const QUICK_EMOJIS = ['😂', '😱', '😭', '🔥'] as const;

interface LiveChatPanelProps {
  messages: ChatMessage[];
  players: Player[];
  currentPlayer?: Player;
  isOnlineMode: boolean;
  localPlayerId: number | null;
  variant?: 'sidebar' | 'mobile';
  onSendChat: (senderId: number, text: string) => void;
}

export const LiveChatPanel: React.FC<LiveChatPanelProps> = ({
  messages,
  players,
  currentPlayer,
  isOnlineMode,
  localPlayerId,
  variant = 'sidebar',
  onSendChat,
}) => {
  const activePlayers = players.filter((p) => !p.bankrupt);
  const [senderId, setSenderId] = useState<number>(
    isOnlineMode && localPlayerId ? localPlayerId : currentPlayer?.id ?? activePlayers[0]?.id ?? 1
  );
  const [text, setText] = useState('');
  const [mobileExpanded, setMobileExpanded] = useState(false);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (isOnlineMode && localPlayerId) {
      setSenderId(localPlayerId);
      return;
    }
    if (currentPlayer && !currentPlayer.bankrupt) {
      setSenderId(currentPlayer.id);
    }
  }, [currentPlayer?.id, isOnlineMode, localPlayerId]);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages.length, mobileExpanded]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;
    onSendChat(senderId, trimmed);
    setText('');
  };

  const handleEmoji = (emoji: string) => {
    onSendChat(senderId, emoji);
  };

  const latestMsg = messages[messages.length - 1];

  if (variant === 'mobile') {
    return (
      <div className="relative flex flex-col gap-1 w-full">
        {/* Expandable chat history drawer on mobile */}
        {mobileExpanded && (
          <div className="cartoon-box bg-[#FFFDF8] rounded-xl p-2 max-h-36 overflow-y-auto space-y-1 shadow-lg">
            {messages.length === 0 ? (
              <div className="text-[11px] text-[#7A6652] text-center py-2">
                Belum ada obrolan keluarga. Kirim pesan atau emoji!
              </div>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className="text-[11px] leading-snug px-2 py-1 rounded-lg bg-white border border-[#EADBC4] flex items-start gap-1.5"
                  style={{ borderLeft: `4px solid ${m.senderColor}` }}
                >
                  <span
                    className="font-extrabold shrink-0"
                    style={{ color: m.senderColor }}
                  >
                    {m.senderName}:
                  </span>
                  <span className="text-[#2B2118] break-words">{m.text}</span>
                </div>
              ))
            )}
          </div>
        )}

        {/* Latest chat preview + expand toggle */}
        <div className="flex items-center gap-1.5 [@media(max-height:520px)]:hidden">
          <button
            type="button"
            onClick={() => setMobileExpanded((prev) => !prev)}
            className="flex-1 min-w-0 px-2 py-1 rounded-lg bg-[#FFF8EB] border border-[#D8C7AE] text-left flex items-center justify-between gap-1.5 cursor-pointer"
          >
            <div className="flex items-center gap-1.5 min-w-0 text-[11px]">
              <MessageCircle className="w-3.5 h-3.5 text-orange-600 shrink-0" />
              {latestMsg ? (
                <span className="truncate">
                  <strong style={{ color: latestMsg.senderColor }}>
                    {latestMsg.senderName}:
                  </strong>{' '}
                  {latestMsg.text}
                </span>
              ) : (
                <span className="text-[#7A6652] truncate">
                  Live Chat Keluarga...
                </span>
              )}
            </div>
            {mobileExpanded ? (
              <ChevronDown className="w-3.5 h-3.5 text-[#6B5847] shrink-0" />
            ) : (
              <ChevronUp className="w-3.5 h-3.5 text-[#6B5847] shrink-0" />
            )}
          </button>

          <div className="flex items-center gap-1 shrink-0">
            {QUICK_EMOJIS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => handleEmoji(emoji)}
                className="w-7 h-7 rounded-lg bg-[#FFF4E0] hover:bg-amber-200 border border-[#2B2118]/30 text-sm flex items-center justify-center cursor-pointer active:scale-90 transition-transform"
                title={`Kirim ${emoji}`}
              >
                {emoji}
              </button>
            ))}
          </div>
        </div>

        {/* Input row */}
        <form onSubmit={handleSubmit} className="flex items-center gap-1.5">
          {!isOnlineMode && activePlayers.length > 0 && (
            <button
              type="button"
              onClick={() => {
                const idx = activePlayers.findIndex((p) => p.id === senderId);
                const next = activePlayers[(idx + 1) % activePlayers.length];
                if (next) setSenderId(next.id);
              }}
              title="Ganti pengirim chat"
              className="px-2 py-1.5 rounded-lg border-2 border-[#2B2118] bg-[#FFF8EB] text-[10px] font-extrabold inline-flex items-center gap-1 shrink-0 cursor-pointer"
            >
              <span
                className="w-2.5 h-2.5 rounded-full border border-[#2B2118]"
                style={{
                  backgroundColor:
                    activePlayers.find((p) => p.id === senderId)?.color || '#F97316',
                }}
              />
              <span className="max-w-[56px] truncate">
                {activePlayers.find((p) => p.id === senderId)?.name || 'Chat'}
              </span>
            </button>
          )}

          <input
            type="text"
            maxLength={80}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Ketik chat keluarga..."
            className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border-2 border-[#2B2118] bg-[#FFFDF9] text-xs font-semibold text-[#2B2118] focus:outline-none focus:ring-2 focus:ring-orange-400"
          />

          <button
            type="submit"
            aria-label="Kirim chat"
            className="cartoon-btn px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold inline-flex items-center justify-center cursor-pointer shrink-0"
          >
            <SendHorizontal className="w-3.5 h-3.5" />
          </button>
        </form>
      </div>
    );
  }

  // Desktop Sidebar Live Chat Panel (replaces old Kocok Dadu card)
  return (
    <div className="cartoon-box bg-white rounded-2xl p-3 flex flex-col gap-2 shrink-0">
      <div className="flex items-center justify-between gap-2 pb-1.5 border-b-2 border-[#F3E6D0]">
        <div className="flex items-center gap-1.5">
          <MessageCircle className="w-4 h-4 text-orange-600 shrink-0" />
          <h2 className="font-display text-sm font-bold text-[#2B2118]">
            Live Chat Keluarga
          </h2>
        </div>

        {!isOnlineMode && activePlayers.length > 0 && (
          <div className="flex items-center gap-1">
            {activePlayers.map((p) => (
              <button
                key={`chat-sender-${p.id}`}
                type="button"
                onClick={() => setSenderId(p.id)}
                title={`Chat sebagai ${p.name}`}
                className={`w-5 h-5 rounded-full border-2 cursor-pointer transition-transform ${
                  senderId === p.id
                    ? 'border-[#2B2118] scale-115 ring-2 ring-amber-300'
                    : 'border-[#2B2118]/30 opacity-65 hover:opacity-100'
                }`}
                style={{ backgroundColor: p.color }}
              />
            ))}
          </div>
        )}
      </div>

      {/* Scrollable short chat history */}
      <div
        ref={listRef}
        className="h-24 overflow-y-auto space-y-1.5 pr-0.5 bg-[#FFFDF8] rounded-xl p-2 border border-[#EFE2CC]"
      >
        {messages.length === 0 ? (
          <div className="h-full flex items-center justify-center text-[11px] text-[#7A6652] text-center">
            Ajak keluarga bercanda lewat chat atau emoji!
          </div>
        ) : (
          messages.map((m) => (
            <div
              key={m.id}
              className="text-[11px] leading-snug px-2 py-1 rounded-lg bg-white border border-[#EADBC4]"
              style={{ borderLeft: `4px solid ${m.senderColor}` }}
            >
              <span
                className="font-extrabold mr-1"
                style={{ color: m.senderColor }}
              >
                {m.senderName}:
              </span>
              <span className="text-[#2B2118] break-words">{m.text}</span>
            </div>
          ))
        )}
      </div>

      {/* Quick Emoji Reactions */}
      <div className="flex items-center justify-between gap-1.5">
        <span className="text-[10px] font-bold text-[#6B5847]">Reaksi Cepat:</span>
        <div className="flex items-center gap-1.5">
          {QUICK_EMOJIS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => handleEmoji(emoji)}
              className="w-7 h-7 rounded-lg bg-[#FFF4E0] hover:bg-amber-200 border border-[#2B2118]/40 text-sm flex items-center justify-center cursor-pointer active:scale-90 transition-transform"
              title={`Kirim reaksi ${emoji}`}
            >
              {emoji}
            </button>
          ))}
        </div>
      </div>

      {/* Text Input + Send */}
      <form onSubmit={handleSubmit} className="flex items-center gap-1.5">
        <input
          type="text"
          maxLength={80}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Tulis pesan..."
          className="flex-1 min-w-0 px-2.5 py-1.5 rounded-xl border-2 border-[#2B2118] bg-[#FFFDF9] text-xs font-semibold text-[#2B2118] focus:outline-none focus:ring-2 focus:ring-orange-400"
        />
        <button
          type="submit"
          aria-label="Kirim"
          className="cartoon-btn px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
        >
          <SendHorizontal className="w-3.5 h-3.5" />
          <span>Kirim</span>
        </button>
      </form>
    </div>
  );
};

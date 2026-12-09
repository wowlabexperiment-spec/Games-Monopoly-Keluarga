import React, { useEffect, useRef, useState } from 'react';
import { ChatMessage, Player } from '../types/game';
import { SendHorizontal, MessageCircle } from 'lucide-react';

export const QUICK_EMOJIS = ['😂', '😱', '😭', '🔥'] as const;

interface LiveChatPanelProps {
  messages: ChatMessage[];
  players: Player[];
  currentPlayer?: Player;
  isOnlineMode: boolean;
  localPlayerId: number | null;
  onSendChat: (senderId: number, text: string) => void;
}

export const LiveChatPanel: React.FC<LiveChatPanelProps> = ({
  messages,
  players,
  currentPlayer,
  isOnlineMode,
  localPlayerId,
  onSendChat,
}) => {
  const activePlayers = players.filter((p) => !p.bankrupt);
  const [senderId, setSenderId] = useState<number>(
    isOnlineMode && localPlayerId
      ? localPlayerId
      : currentPlayer?.id ?? activePlayers[0]?.id ?? 1
  );
  const [text, setText] = useState('');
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
  }, [messages.length]);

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

  return (
    <div className="flex flex-col gap-[1.2cqh] h-full min-h-0">
      {/* Sender Switcher (Offline mode only) */}
      <div className="flex items-center justify-between gap-[0.8cqw] pb-[0.8cqh] border-b border-[#EFE2CC]">
        <div
          className="flex items-center gap-[0.5cqw] font-bold text-[#2B2118]"
          style={{ fontSize: 'clamp(10px, 1.2cqw, 15px)' }}
        >
          <MessageCircle className="w-[1.3cqw] h-[1.3cqw] text-orange-600 shrink-0" />
          <span>Obrolan &amp; Reaksi Keluarga</span>
        </div>

        {!isOnlineMode && activePlayers.length > 0 && (
          <div className="flex items-center gap-[0.45cqw]">
            {activePlayers.map((p) => (
              <button
                key={`chat-sender-${p.id}`}
                type="button"
                onClick={() => setSenderId(p.id)}
                title={`Chat sebagai ${p.name}`}
                className={`px-[0.65cqw] py-[0.35cqh] rounded-[0.6cqw] border font-bold inline-flex items-center gap-[0.35cqw] cursor-pointer transition-all ${
                  senderId === p.id
                    ? 'bg-[#2B2118] text-white border-[#2B2118]'
                    : 'bg-white text-[#5C4B3B] border-[#D8C7AE] hover:bg-amber-50'
                }`}
                style={{ fontSize: 'clamp(8px, 0.95cqw, 12px)' }}
              >
                <span
                  className="w-[0.75cqw] h-[0.75cqw] min-w-[7px] min-h-[7px] rounded-full border border-white/60"
                  style={{ backgroundColor: p.color }}
                />
                <span className="truncate max-w-[7cqw]">{p.name}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Scrollable Chat History */}
      <div
        ref={listRef}
        className="flex-1 min-h-[18cqh] overflow-y-auto space-y-[0.8cqh] bg-[#FFFDF8] rounded-[0.9cqw] p-[1cqw] border border-[#EFE2CC]"
      >
        {messages.length === 0 ? (
          <div
            className="h-full flex items-center justify-center text-[#7A6652] text-center py-[3cqh]"
            style={{ fontSize: 'clamp(10px, 1.15cqw, 14px)' }}
          >
            Belum ada obrolan. Kirim pesan lucu atau reaksi cepat di bawah!
          </div>
        ) : (
          messages.map((m) => (
            <div
              key={m.id}
              className="leading-snug px-[0.9cqw] py-[0.65cqh] rounded-[0.75cqw] bg-white border border-[#EADBC4]"
              style={{ fontSize: 'clamp(10px, 1.15cqw, 14px)' }}
            >
              <span
                className="inline-block w-[0.65cqw] h-[0.65cqw] min-w-[6px] min-h-[6px] rounded-full mr-[0.45cqw] align-middle"
                style={{ backgroundColor: m.senderColor }}
              />
              <span
                className="font-extrabold mr-[0.45cqw]"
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
      <div className="flex items-center justify-between gap-[0.8cqw]">
        <span
          className="font-bold text-[#6B5847]"
          style={{ fontSize: 'clamp(9px, 1.05cqw, 13px)' }}
        >
          Reaksi Cepat:
        </span>
        <div className="flex items-center gap-[0.6cqw]">
          {QUICK_EMOJIS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => handleEmoji(emoji)}
              className="w-[3.2cqw] h-[3.2cqw] min-w-[30px] min-h-[30px] rounded-[0.75cqw] bg-[#FFF4E0] hover:bg-amber-200 border border-[#2B2118]/35 flex items-center justify-center cursor-pointer active:scale-90 transition-transform"
              style={{ fontSize: 'clamp(13px, 1.5cqw, 20px)' }}
              title={`Kirim ${emoji}`}
            >
              {emoji}
            </button>
          ))}
        </div>
      </div>

      {/* Input Row */}
      <form onSubmit={handleSubmit} className="flex items-center gap-[0.6cqw]">
        <input
          type="text"
          maxLength={80}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Tulis pesan untuk keluarga..."
          className="flex-1 min-w-0 px-[1cqw] py-[0.85cqh] rounded-[0.8cqw] border-[1.5px] border-[#2B2118] bg-[#FFFDF9] font-semibold text-[#2B2118] focus:outline-none focus:ring-2 focus:ring-orange-400"
          style={{ fontSize: 'clamp(10px, 1.15cqw, 14px)' }}
        />
        <button
          type="submit"
          aria-label="Kirim chat"
          className="cartoon-btn px-[1.4cqw] py-[0.85cqh] rounded-[0.8cqw] bg-sky-600 hover:bg-sky-700 text-white font-bold inline-flex items-center gap-[0.4cqw] cursor-pointer shrink-0"
          style={{ fontSize: 'clamp(10px, 1.15cqw, 14px)' }}
        >
          <SendHorizontal className="w-[1.2cqw] h-[1.2cqw]" />
          <span>Kirim</span>
        </button>
      </form>
    </div>
  );
};

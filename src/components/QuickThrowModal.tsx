import React, { useEffect, useState } from 'react';
import { Player, ThrowablePropType } from '../types/game';
import { PropCartoonIcon, THROW_PROPS } from './ThrowPropsLayer';
import { X, Send } from 'lucide-react';

interface QuickThrowModalProps {
  open: boolean;
  players: Player[];
  currentPlayer?: Player;
  isOnlineMode: boolean;
  localPlayerId: number | null;
  onClose: () => void;
  onThrowProp: (
    fromPlayerId: number,
    toPlayerId: number,
    prop: ThrowablePropType,
    originElement: HTMLElement | null
  ) => void;
}

export const QuickThrowModal: React.FC<QuickThrowModalProps> = ({
  open,
  players,
  currentPlayer,
  isOnlineMode,
  localPlayerId,
  onClose,
  onThrowProp,
}) => {
  const activePlayers = players.filter((p) => !p.bankrupt);

  const [throwerId, setThrowerId] = useState<number>(
    isOnlineMode && localPlayerId
      ? localPlayerId
      : currentPlayer?.id ?? activePlayers[0]?.id ?? 1
  );
  const [targetId, setTargetId] = useState<number>(
    activePlayers.find((p) => p.id !== throwerId)?.id ?? activePlayers[0]?.id ?? 1
  );

  useEffect(() => {
    if (!open) return;
    const defaultFrom =
      isOnlineMode && localPlayerId
        ? localPlayerId
        : currentPlayer && !currentPlayer.bankrupt
        ? currentPlayer.id
        : activePlayers[0]?.id ?? 1;

    setThrowerId(defaultFrom);
    setTargetId((prev) => {
      if (prev !== defaultFrom && activePlayers.some((p) => p.id === prev)) {
        return prev;
      }
      return activePlayers.find((p) => p.id !== defaultFrom)?.id ?? defaultFrom;
    });
  }, [open, currentPlayer?.id, isOnlineMode, localPlayerId]);

  if (!open || activePlayers.length < 2) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="cartoon-box bg-[#FFFDF7] w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl p-4 sm:p-5 text-[#2B2118] space-y-3.5 max-h-[85dvh] overflow-y-auto">
        <div className="flex items-center justify-between border-b-2 border-[#EFE2CC] pb-2.5">
          <div className="flex items-center gap-2">
            <Send className="w-4 h-4 text-orange-600" />
            <h3 className="font-display text-base sm:text-lg font-bold">
              Lempar Properti Keluarga!
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="p-1.5 rounded-xl hover:bg-amber-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!isOnlineMode && (
          <div>
            <span className="block text-xs font-bold text-[#5C4B3B] mb-1.5">
              Pelempar:
            </span>
            <div className="flex flex-wrap gap-1.5">
              {activePlayers.map((p) => (
                <button
                  key={`q-from-${p.id}`}
                  type="button"
                  onClick={() => {
                    setThrowerId(p.id);
                    if (targetId === p.id) {
                      const other = activePlayers.find((o) => o.id !== p.id);
                      if (other) setTargetId(other.id);
                    }
                  }}
                  className={`px-3 py-1 rounded-xl text-xs font-bold border-2 inline-flex items-center gap-1.5 cursor-pointer ${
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
                  key={`q-to-${p.id}`}
                  type="button"
                  onClick={() => setTargetId(p.id)}
                  className={`px-3 py-1 rounded-xl text-xs font-bold border-2 inline-flex items-center gap-1.5 cursor-pointer ${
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

        <div>
          <span className="block text-xs font-bold text-[#5C4B3B] mb-1.5">
            Pilih Benda Lemparan (Bebas Kapan Saja):
          </span>
          <div className="grid grid-cols-2 gap-2.5">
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
                  <PropCartoonIcon prop={item.id} className="w-10 h-10" />
                </div>
                <span className="text-xs font-extrabold text-[#2B2118]">
                  {item.name}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

import React from 'react';
import { CHARACTER_LIST } from '../data/gameData';
import { Player, PropertyState } from '../types/game';
import { formatRupiah } from '../utils/format';
import { SpriteAnimator } from './SpriteAnimator';
import { Trophy, RotateCcw } from 'lucide-react';

interface VictoryModalProps {
  winner: Player | null;
  players: Player[];
  properties: Record<number, PropertyState>;
  onPlayAgain: () => void;
}

const CONFETTI_COLORS = [
  '#EF4444',
  '#F59E0B',
  '#10B981',
  '#0EA5E9',
  '#8B5CF6',
  '#EC4899',
];

export const VictoryModal: React.FC<VictoryModalProps> = ({
  winner,
  players,
  properties,
  onPlayAgain,
}) => {
  if (!winner) return null;

  const charMeta =
    CHARACTER_LIST.find((c) => c.id === winner.character) || CHARACTER_LIST[0];

  const getAssetCount = (playerId: number) =>
    Object.values(properties).filter((p) => p.ownerId === playerId).length;

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-hidden">
      {/* Confetti particles */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        {Array.from({ length: 36 }).map((_, idx) => {
          const left = (idx * 17) % 100;
          const delay = ((idx * 0.23) % 2.4).toFixed(2);
          const duration = (2.6 + (idx % 5) * 0.45).toFixed(2);
          const color = CONFETTI_COLORS[idx % CONFETTI_COLORS.length];
          return (
            <span
              key={idx}
              className="absolute top-0 w-3 h-3 rounded-sm animate-confetti"
              style={{
                left: `${left}%`,
                backgroundColor: color,
                animationDelay: `${delay}s`,
                animationDuration: `${duration}s`,
              }}
            />
          );
        })}
      </div>

      <div className="relative cartoon-box bg-[#FFFDF7] rounded-3xl w-full max-w-md max-h-[88dvh] overflow-y-auto p-5 sm:p-6 text-center text-[#2B2118]">
        <div className="w-12 h-12 sm:w-14 sm:h-14 mx-auto mb-3 rounded-2xl bg-yellow-400 border-[3px] border-[#2B2118] shadow-[0_4px_0_#2B2118] flex items-center justify-center">
          <Trophy className="w-7 h-7 sm:w-8 sm:h-8 text-[#2B2118]" />
        </div>

        <div className="text-xs font-extrabold uppercase tracking-wider text-orange-600 mb-1">
          Penguasa Rumah Tangga!
        </div>
        <h2 className="font-display text-2xl sm:text-3xl font-bold mb-4">
          {winner.name} Menang!
        </h2>

        <div
          className="w-24 h-24 mx-auto rounded-full bg-white flex items-center justify-center p-2 mb-4"
          style={{
            border: `4px solid ${winner.color}`,
            boxShadow: '0 4px 0 #2B2118',
          }}
        >
          <SpriteAnimator
            src={charMeta.spriteUrl}
            alt={winner.name}
            aspectRatio={charMeta.aspectRatio}
            animate={true}
            className="h-full"
          />
        </div>

        <div className="bg-amber-50 border-2 border-[#EADBC4] rounded-2xl p-3 mb-5 space-y-2 text-left">
          <div className="text-xs font-extrabold text-[#6B5847] uppercase tracking-wider">
            Ringkasan Pemain
          </div>
          {players.map((p) => (
            <div
              key={p.id}
              className="flex items-center justify-between text-xs sm:text-sm py-1 border-b border-[#EFE2CC] last:border-0"
            >
              <div className="flex items-center gap-2 font-bold">
                <span
                  className="w-3 h-3 rounded-full border border-[#2B2118]"
                  style={{ backgroundColor: p.color }}
                />
                <span>{p.name}</span>
                {p.bankrupt && (
                  <span className="text-[11px] text-rose-600">(Gugur)</span>
                )}
              </div>
              <div className="font-extrabold tabular-nums text-right">
                {p.bankrupt
                  ? 'Bangkrut'
                  : `${formatRupiah(p.money)} · ${getAssetCount(p.id)} aset`}
              </div>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={onPlayAgain}
          className="cartoon-btn w-full py-3 px-6 rounded-2xl bg-orange-500 hover:bg-orange-600 text-white font-display text-lg font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <RotateCcw className="w-5 h-5" />
          <span>Main Lagi</span>
        </button>
      </div>
    </div>
  );
};

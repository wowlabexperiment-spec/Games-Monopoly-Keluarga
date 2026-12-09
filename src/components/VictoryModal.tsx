import React from 'react';
import { CHARACTER_LIST } from '../data/gameData';
import { Player, PropertyState } from '../types/game';
import { formatRupiah } from '../utils/format';
import { PaperCutout } from './PaperCutout';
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
    <div className="absolute inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-[2cqw] overflow-hidden">
      {/* Confetti particles */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        {Array.from({ length: 28 }).map((_, idx) => {
          const left = (idx * 19) % 100;
          const delay = ((idx * 0.23) % 2.4).toFixed(2);
          const duration = (2.6 + (idx % 5) * 0.45).toFixed(2);
          const color = CONFETTI_COLORS[idx % CONFETTI_COLORS.length];
          return (
            <span
              key={idx}
              className="absolute top-0 w-[0.9cqw] h-[0.9cqw] rounded-sm animate-confetti"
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

      <div className="relative cartoon-box bg-[#FFFDF7] rounded-[1.8cqw] w-[min(48cqw,460px)] max-h-[88cqh] overflow-y-auto p-[2cqw] text-center text-[#2B2118]">
        <div className="w-[4.2cqw] h-[4.2cqw] min-w-[32px] min-h-[32px] mx-auto mb-[1cqh] rounded-[1cqw] bg-yellow-400 border-2 border-[#2B2118] shadow-[0_0.4cqh_0_#2B2118] flex items-center justify-center">
          <Trophy className="w-[2.4cqw] h-[2.4cqw] text-[#2B2118]" />
        </div>

        <div
          className="font-extrabold uppercase tracking-wider text-orange-600 mb-[0.3cqh]"
          style={{ fontSize: 'clamp(9px, 1cqw, 13px)' }}
        >
          Penguasa Rumah Tangga!
        </div>
        <h2
          className="font-display font-bold mb-[1.4cqh]"
          style={{ fontSize: 'clamp(15px, 2cqw, 28px)' }}
        >
          {winner.name} Menang!
        </h2>

        <div
          className="w-[7.5cqw] h-[7.5cqw] min-w-[56px] min-h-[56px] mx-auto rounded-full bg-white flex items-center justify-center p-[0.5cqw] mb-[1.5cqh] overflow-hidden"
          style={{
            border: `3px solid ${winner.color}`,
            boxShadow: '0 0.45cqh 0 #2B2118',
          }}
        >
          <PaperCutout
            src={charMeta.spriteUrl}
            alt={winner.name}
            className="w-full h-full"
            withShadow={false}
          />
        </div>

        <div className="bg-amber-50 border border-[#EADBC4] rounded-[1cqw] p-[1.1cqw] mb-[1.6cqh] space-y-[0.7cqh] text-left">
          <div
            className="font-extrabold text-[#6B5847] uppercase tracking-wider"
            style={{ fontSize: 'clamp(8px, 0.95cqw, 12px)' }}
          >
            Ringkasan Pemain
          </div>
          {players.map((p) => (
            <div
              key={p.id}
              className="flex items-center justify-between py-[0.4cqh] border-b border-[#EFE2CC] last:border-0"
              style={{ fontSize: 'clamp(9px, 1.1cqw, 14px)' }}
            >
              <div className="flex items-center gap-[0.5cqw] font-bold">
                <span
                  className="w-[0.8cqw] h-[0.8cqw] min-w-[8px] min-h-[8px] rounded-full border border-[#2B2118]"
                  style={{ backgroundColor: p.color }}
                />
                <span>{p.name}</span>
                {p.bankrupt && (
                  <span className="text-rose-600">(Gugur)</span>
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
          className="cartoon-btn w-full py-[1.1cqh] px-[1.8cqw] rounded-[1cqw] bg-orange-500 hover:bg-orange-600 text-white font-display font-bold inline-flex items-center justify-center gap-[0.5cqw] cursor-pointer"
          style={{ fontSize: 'clamp(11px, 1.35cqw, 18px)' }}
        >
          <RotateCcw className="w-[1.3cqw] h-[1.3cqw]" />
          <span>Main Lagi</span>
        </button>
      </div>
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import { preloadAllGameAssets } from '../utils/assetLoader';
import { Dices, Sparkles } from 'lucide-react';

interface PreloaderScreenProps {
  onComplete: () => void;
}

export const PreloaderScreen: React.FC<PreloaderScreenProps> = ({ onComplete }) => {
  const [targetPercent, setTargetPercent] = useState(0);
  const [displayPercent, setDisplayPercent] = useState(0);
  const [statusLabel, setStatusLabel] = useState('Menyiapkan papan permainan...');
  const [assetsReady, setAssetsReady] = useState(false);

  // 1. Download, decode, and pre-process all 12 GitHub assets into Paper Cut-Outs
  useEffect(() => {
    let active = true;

    preloadAllGameAssets((progress) => {
      if (!active) return;
      setTargetPercent(progress.percent);
      setStatusLabel(`Memuat ${progress.currentLabel} (${progress.loaded}/${progress.total})`);
    }).then(() => {
      if (!active) return;
      setTargetPercent(100);
      setStatusLabel('Semua aset siap dimainkan!');
      setAssetsReady(true);
    });

    return () => {
      active = false;
    };
  }, []);

  // 2. Smoothly ease displayed percentage toward targetPercent
  useEffect(() => {
    let rafId = 0;
    const step = () => {
      setDisplayPercent((prev) => {
        if (prev >= targetPercent) return prev;
        const diff = targetPercent - prev;
        const next = diff < 0.8 ? targetPercent : prev + Math.max(0.8, diff * 0.16);
        return Math.min(100, next);
      });
      rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [targetPercent]);

  // 3. Enter Lobby cleanly right after smooth progress hits 100%
  useEffect(() => {
    if (!assetsReady || displayPercent < 99.5) return;
    const timer = window.setTimeout(() => {
      onComplete();
    }, 260);
    return () => window.clearTimeout(timer);
  }, [assetsReady, displayPercent, onComplete]);

  const shownPct = Math.round(displayPercent);

  return (
    <div className="w-full h-full bg-[#FFF8EB] text-[#2B2118] flex flex-col items-center justify-center px-[6cqw] relative overflow-hidden select-none">
      {/* Subtle decorative warm corner accents */}
      <div className="w-[min(78cqw,580px)] cartoon-box bg-white rounded-[2.2cqw] p-[3.2cqw] flex flex-col items-center text-center">
        <div className="w-[6.5cqw] h-[6.5cqw] rounded-[1.5cqw] bg-orange-500 border-2 border-[#2B2118] shadow-[0_0.5cqh_0_#2B2118] flex items-center justify-center mb-[1.6cqh]">
          <Dices className="w-[3.6cqw] h-[3.6cqw] text-white" />
        </div>

        <h1
          className="font-display font-bold tracking-tight text-[#2B2118] leading-tight"
          style={{ fontSize: 'clamp(16px, 3.2cqw, 44px)', textWrap: 'balance' }}
        >
          MONOPOLI : <span className="text-orange-600">DRAMA KELUARGA</span>
        </h1>

        <p
          className="text-[#6B5847] font-semibold mt-[0.8cqh] mb-[3cqh]"
          style={{ fontSize: 'clamp(10px, 1.35cqw, 18px)' }}
        >
          Menyiapkan papan, kartu, dan pion keluarga anti-lag...
        </p>

        {/* Smooth Progress Bar */}
        <div className="w-full space-y-[1cqh]">
          <div className="flex items-center justify-between font-extrabold text-[#2B2118]">
            <span
              className="text-[#5C4B3B] truncate pr-2 inline-flex items-center gap-[0.5cqw]"
              style={{ fontSize: 'clamp(9px, 1.2cqw, 15px)' }}
            >
              <Sparkles className="w-[1.2cqw] h-[1.2cqw] text-orange-500 shrink-0" />
              <span>{statusLabel}</span>
            </span>
            <span
              className="tabular-nums text-orange-600 shrink-0"
              style={{ fontSize: 'clamp(11px, 1.5cqw, 20px)' }}
            >
              {shownPct}%
            </span>
          </div>

          <div className="w-full h-[2.8cqh] min-h-[12px] rounded-full bg-[#FFF0D4] border-2 border-[#2B2118] overflow-hidden p-[0.25cqh]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-orange-500 via-amber-400 to-emerald-500 transition-[width] duration-75 ease-out"
              style={{ width: `${Math.max(4, displayPercent)}%` }}
            />
          </div>
        </div>

        <div
          className="mt-[2.8cqh] font-bold text-[#6B5847]"
          style={{ fontSize: 'clamp(9px, 1.15cqw, 14px)' }}
        >
          Pengembang Gim: <span className="text-[#2B2118] font-extrabold">Irham Halik</span>
        </div>
      </div>
    </div>
  );
};

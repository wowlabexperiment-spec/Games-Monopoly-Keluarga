import React, { useState } from 'react';
import {
  ASSETS,
  BOARD_TILES,
  TRAP_CATALOG,
  TRAP_TYPES,
} from '../data/gameData';
import { ActiveModal, Player, PropertyState, TrapType } from '../types/game';
import { formatRupiah } from '../utils/format';
import { SpriteAnimator } from './SpriteAnimator';
import { Check, X, ArrowUpCircle, ShoppingBag, Sparkles, Flame } from 'lucide-react';

interface CardModalProps {
  modal: ActiveModal;
  players: Player[];
  properties: Record<number, PropertyState>;
  isLocalTurn: boolean;
  onBuyProperty: (tileId: number) => void;
  onUpgradeProperty: (tileId: number) => void;
  onSkipProperty: () => void;
  onResolveCard: () => void;
  onBuyTrap: (trapType: TrapType) => void;
  onCloseModal: () => void;
}

export const CardModal: React.FC<CardModalProps> = ({
  modal,
  players,
  properties,
  isLocalTurn,
  onBuyProperty,
  onUpgradeProperty,
  onSkipProperty,
  onResolveCard,
  onBuyTrap,
  onCloseModal,
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  if (!modal) return null;

  // 1. BUY OR UPGRADE PROPERTY OR INSPECT TILE (using kartu asset.jpg frame)
  if (
    modal.type === 'buy_property' ||
    modal.type === 'upgrade_property' ||
    modal.type === 'tile_inspect'
  ) {
    const tile = BOARD_TILES[modal.tileId];
    const prop = properties[tile.id];
    const owner =
      prop && prop.ownerId !== null
        ? players.find((p) => p.id === prop.ownerId)
        : undefined;
    const currentPlayer =
      'playerId' in modal ? players.find((p) => p.id === modal.playerId) : undefined;
    const isBuy = modal.type === 'buy_property';
    const isUpgrade = modal.type === 'upgrade_property';
    const isInspect = modal.type === 'tile_inspect';

    const price = tile.price || 0;
    const baseRent = tile.baseRent || 0;
    const upgradeCost = Math.round(price * 0.5);
    const currentLevel = prop?.level || 1;
    const nextLevel = Math.min(3, currentLevel + 1);
    const canAffordBuy = currentPlayer ? currentPlayer.money >= price : false;
    const canAffordUpgrade = currentPlayer ? currentPlayer.money >= upgradeCost : false;
    const isScolded = currentPlayer ? currentPlayer.scoldedRounds > 0 : false;

    return (
      <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-2 sm:p-4">
        <div className="relative w-[min(92vw,360px,calc(88dvh*1792/2400))] aspect-[1792/2400] rounded-2xl overflow-hidden shadow-2xl animate-in zoom-in-95 duration-150">
          {!imgFailed ? (
            <img
              src={ASSETS.CARDS.asset}
              alt="Kartu Sertifikat Aset"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="absolute inset-0 w-full h-full object-fill pointer-events-none"
            />
          ) : (
            <div className="absolute inset-0 bg-[#FAF6E8] border-4 border-[#2B2118] rounded-2xl" />
          )}

          {/* Header Bar aligned to kartu asset.jpg red bar */}
          <div
            className="absolute left-[13%] right-[13%] top-[13%] h-[8%] flex items-center justify-center px-3 rounded-sm"
            style={{
              backgroundColor: tile.colorHex || '#EF4444',
            }}
          >
            <h3 className="font-display text-white font-bold text-sm sm:text-base text-center leading-tight drop-shadow-[0_1.5px_0_rgba(0,0,0,0.65)] truncate">
              {tile.name}
            </h3>
          </div>

          {/* Inner Body Area */}
          <div className="absolute left-[14%] right-[14%] top-[24%] bottom-[11%] flex flex-col justify-between p-1.5 sm:p-2 text-[#2B2118] overflow-y-auto">
            <div>
              <div className="text-center text-[11px] font-bold uppercase tracking-wider text-[#7A6652] mb-1">
                {tile.colorGroup || tile.kind}
              </div>
              <p className="text-xs text-center text-[#4A3B2C] leading-snug mb-3">
                {tile.description}
              </p>

              {(tile.kind === 'property' || tile.kind === 'utility') && (
                <div className="bg-white/80 rounded-xl border border-[#D8CEB8] p-2.5 space-y-1.5 text-xs">
                  <div className="flex justify-between font-bold">
                    <span>Harga Beli</span>
                    <span className="tabular-nums text-orange-700">{formatRupiah(price)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Sewa Lv. 1</span>
                    <span className="font-bold tabular-nums">{formatRupiah(baseRent)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Sewa Lv. 2 (★★)</span>
                    <span className="font-bold tabular-nums">{formatRupiah(baseRent * 2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Sewa Lv. 3 (★★★)</span>
                    <span className="font-bold tabular-nums">{formatRupiah(baseRent * 4)}</span>
                  </div>
                  <div className="pt-1 border-t border-[#E6DEC8] flex justify-between text-[11px] text-[#5C4B3B]">
                    <span>Biaya Upgrade</span>
                    <span className="font-bold tabular-nums">{formatRupiah(upgradeCost)}</span>
                  </div>
                </div>
              )}

              {owner && (
                <div className="mt-2.5 flex items-center justify-center gap-2 text-xs font-bold">
                  <span
                    className="w-3 h-3 rounded-full border border-[#2B2118]"
                    style={{ backgroundColor: owner.color }}
                  />
                  <span>
                    Milik {owner.name} (Level {prop.level})
                  </span>
                </div>
              )}

              {isBuy && isScolded && (
                <div className="mt-2 p-2 rounded-lg bg-rose-100 border border-rose-400 text-rose-800 text-[11px] font-bold text-center">
                  Lagi kena Omelan Tetangga! Tidak bisa beli aset putaran ini.
                </div>
              )}
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col gap-2 pt-2">
              {isBuy && !isLocalTurn && (
                <div className="py-2.5 px-3 rounded-xl bg-amber-100 border-2 border-[#2B2118] text-center text-xs font-extrabold text-[#2B2118]">
                  Giliran {currentPlayer?.name} sedang jalan...
                </div>
              )}

              {isBuy && isLocalTurn && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={!canAffordBuy || isScolded}
                    onClick={() => onBuyProperty(tile.id)}
                    className="cartoon-btn flex-1 py-2 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-600 disabled:bg-slate-300 disabled:text-slate-500 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <Check className="w-4 h-4" />
                    <span>Beli ({formatRupiah(price)})</span>
                  </button>
                  <button
                    type="button"
                    onClick={onSkipProperty}
                    className="cartoon-btn py-2 px-3 rounded-xl bg-white hover:bg-amber-50 text-[#2B2118] text-xs font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                    <span>Lewati</span>
                  </button>
                </div>
              )}

              {isUpgrade && !isLocalTurn && (
                <div className="py-2.5 px-3 rounded-xl bg-amber-100 border-2 border-[#2B2118] text-center text-xs font-extrabold text-[#2B2118]">
                  Giliran {currentPlayer?.name} sedang jalan...
                </div>
              )}

              {isUpgrade && isLocalTurn && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={!canAffordUpgrade || currentLevel >= 3}
                    onClick={() => onUpgradeProperty(tile.id)}
                    className="cartoon-btn flex-1 py-2 px-3 rounded-xl bg-amber-400 hover:bg-amber-500 disabled:bg-slate-300 disabled:text-slate-500 text-[#2B2118] text-xs font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <ArrowUpCircle className="w-4 h-4" />
                    <span>
                      Upgrade Lv.{nextLevel} ({formatRupiah(upgradeCost)})
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={onSkipProperty}
                    className="cartoon-btn py-2 px-3 rounded-xl bg-white hover:bg-amber-50 text-[#2B2118] text-xs font-extrabold cursor-pointer"
                  >
                    Nanti
                  </button>
                </div>
              )}

              {isInspect && (
                <button
                  type="button"
                  onClick={onCloseModal}
                  className="cartoon-btn w-full py-2 px-4 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-extrabold cursor-pointer"
                >
                  Tutup
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 2. DRAMA KELUARGA OR REZEKI NOMPLOK CARD
  if (modal.type === 'card') {
    const isDrama = modal.card.deck === 'drama';
    const cardBg = isDrama ? ASSETS.CARDS.drama : ASSETS.CARDS.rezeki;
    const player = players.find((p) => p.id === modal.playerId);

    return (
      <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-2 sm:p-4">
        <div className="relative w-[min(92vw,360px,calc(88dvh*1792/2400))] aspect-[1792/2400] rounded-2xl overflow-hidden shadow-2xl">
          {!imgFailed ? (
            <img
              src={cardBg}
              alt={isDrama ? 'Kartu Drama Keluarga' : 'Kartu Rezeki Nomplok'}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="absolute inset-0 w-full h-full object-fill pointer-events-none"
            />
          ) : (
            <div
              className={`absolute inset-0 border-4 border-[#2B2118] rounded-2xl ${
                isDrama ? 'bg-orange-100' : 'bg-emerald-100'
              }`}
            />
          )}

          {/* Bottom blank card area: Drama (43%..90%), Rezeki (48%..90%) */}
          <div
            className={`absolute left-[13%] right-[13%] bottom-[10%] flex flex-col justify-between p-2 sm:p-2.5 text-[#2B2118] overflow-y-auto ${
              isDrama ? 'top-[42%]' : 'top-[47%]'
            }`}
          >
            <div className="text-center space-y-1.5">
              <div className="text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider text-[#6B5847]">
                {isDrama ? 'Kartu Drama Keluarga' : 'Kartu Rezeki Nomplok'} · {player?.name}
              </div>
              <h3 className="font-display text-base sm:text-lg font-bold leading-snug text-[#2B2118]">
                {modal.card.title}
              </h3>
              <p className="text-xs sm:text-sm text-[#4A3B2C] leading-snug">
                {modal.card.description}
              </p>

              {modal.card.amount && (
                <div
                  className={`inline-block mt-1 px-3 py-1 rounded-xl border-2 border-[#2B2118] font-extrabold text-xs sm:text-sm tabular-nums ${
                    isDrama
                      ? 'bg-rose-500 text-white'
                      : 'bg-emerald-500 text-white'
                  }`}
                >
                  {isDrama ? '-' : '+'}
                  {formatRupiah(modal.card.amount)}
                  {modal.card.effectType === 'pay_each' ||
                  modal.card.effectType === 'collect_each'
                    ? ' / pemain'
                    : ''}
                </div>
              )}
            </div>

            {isLocalTurn ? (
              <button
                type="button"
                onClick={onResolveCard}
                className={`cartoon-btn w-full py-2.5 px-4 rounded-xl text-white font-display text-sm sm:text-base font-bold cursor-pointer inline-flex items-center justify-center gap-1.5 ${
                  isDrama
                    ? 'bg-orange-600 hover:bg-orange-700'
                    : 'bg-emerald-600 hover:bg-emerald-700'
                }`}
              >
                <Sparkles className="w-4 h-4" />
                <span>{isDrama ? 'Terima Nasib!' : 'Klaim Rezeki!'}</span>
              </button>
            ) : (
              <div className="py-2.5 px-3 rounded-xl bg-amber-100 border-2 border-[#2B2118] text-center text-xs font-extrabold text-[#2B2118]">
                Giliran {player?.name} sedang jalan...
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // 3. TOKO KELONTONG (BUY TRAPS)
  if (modal.type === 'shop') {
    const player = players.find((p) => p.id === modal.playerId);
    const bagFull = (player?.traps.length || 0) >= 2;

    return (
      <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4">
        <div className="cartoon-box bg-[#FFFDF7] rounded-2xl w-full max-w-lg max-h-[90dvh] overflow-y-auto p-4 sm:p-5 text-[#2B2118]">
          <div className="flex items-center justify-between border-b-2 border-[#EFE2CC] pb-3 mb-4">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-amber-400 border-2 border-[#2B2118] flex items-center justify-center">
                <ShoppingBag className="w-5 h-5 text-[#2B2118]" />
              </div>
              <div>
                <h3 className="font-display text-lg font-bold">
                  Toko Kelontong Keluarga
                </h3>
                <p className="text-xs text-[#6B5847]">
                  Stok tas {player?.name}: {player?.traps.length || 0}/2 perangkap · Saldo{' '}
                  <span className="font-bold tabular-nums">
                    {formatRupiah(player?.money || 0)}
                  </span>
                </p>
              </div>
            </div>
            {isLocalTurn && (
              <button
                type="button"
                onClick={onCloseModal}
                className="p-1.5 rounded-lg hover:bg-amber-100 cursor-pointer"
                aria-label="Tutup toko"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>

          {bagFull ? (
            <div className="p-4 rounded-xl bg-amber-100 border-2 border-[#2B2118] text-center text-sm font-bold mb-4">
              Tas perangkapmu sudah penuh (maksimal 2 perangkap)! Pasang dulu di papan pada giliranmu.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
              {TRAP_TYPES.map((tType) => {
                const meta = TRAP_CATALOG[tType];
                const canAfford = (player?.money || 0) >= meta.price;
                return (
                  <button
                    key={tType}
                    type="button"
                    disabled={!isLocalTurn || !canAfford || bagFull}
                    onClick={() => onBuyTrap(tType)}
                    className="cartoon-btn bg-white hover:bg-amber-50 disabled:opacity-50 rounded-xl p-3 flex items-center gap-3 text-left cursor-pointer disabled:cursor-not-allowed"
                  >
                    <div
                      className="w-14 h-14 rounded-full border-2 border-[#2B2118] shrink-0 flex items-center justify-center p-1 overflow-hidden"
                      style={{ backgroundColor: meta.badgeBg }}
                    >
                      <SpriteAnimator
                        src={meta.spriteUrl}
                        alt={meta.name}
                        aspectRatio={tType === 'petasan' ? '300 / 396' : '1 / 1'}
                        animate={true}
                        animationType="trap"
                        sticker="sm"
                        className="h-full"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-sm text-[#2B2118]">
                        {meta.name}
                      </div>
                      <div className="text-[11px] text-[#5C4B3B] leading-snug mb-1">
                        {meta.effectText}
                      </div>
                      <div className="text-xs font-extrabold text-emerald-700 tabular-nums">
                        {formatRupiah(meta.price)}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {isLocalTurn ? (
            <button
              type="button"
              onClick={onCloseModal}
              className="cartoon-btn w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-bold text-sm cursor-pointer"
            >
              Selesai Belanja
            </button>
          ) : (
            <div className="py-2.5 px-3 rounded-xl bg-amber-100 border-2 border-[#2B2118] text-center text-xs font-extrabold text-[#2B2118]">
              Giliran {player?.name} sedang jalan...
            </div>
          )}
        </div>
      </div>
    );
  }

  // 4. TRAP TRIGGERED REACTION MODAL
  if (modal.type === 'trap_triggered') {
    const meta = TRAP_CATALOG[modal.trapType];
    const victim = players.find((p) => p.id === modal.victimId);
    const owner = players.find((p) => p.id === modal.ownerId);

    return (
      <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4">
        <div className="cartoon-box bg-[#FFFDF7] rounded-2xl w-full max-w-sm max-h-[90dvh] overflow-y-auto p-4 sm:p-5 text-center text-[#2B2118]">
          <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-rose-600 uppercase tracking-wider mb-2">
            <Flame className="w-4 h-4" />
            <span>Perangkap Terinjak!</span>
          </div>

          <div
            className="w-28 h-28 mx-auto rounded-full border-[3px] border-[#2B2118] shadow-[0_4px_0_#2B2118] flex items-center justify-center p-2 mb-3 overflow-hidden"
            style={{ backgroundColor: meta.badgeBg }}
          >
            <SpriteAnimator
              src={meta.spriteUrl}
              alt={meta.name}
              aspectRatio={modal.trapType === 'petasan' ? '300 / 396' : '1 / 1'}
              animate={true}
              animationType="trap"
              sticker="sm"
              className="h-full"
            />
          </div>

          <h3 className="font-display text-xl font-bold mb-1">
            {meta.reactionTitle}
          </h3>
          <p className="text-xs font-bold text-[#6B5847] mb-2">
            {victim?.name} kena jebakan {meta.name} milik {owner?.name}!
          </p>
          <p className="text-sm text-[#3E3125] bg-amber-50 border-2 border-[#EADBC4] rounded-xl p-3 mb-4">
            {modal.detail}
          </p>

          {isLocalTurn ? (
            <button
              type="button"
              onClick={onCloseModal}
              className="cartoon-btn w-full py-2.5 rounded-xl bg-rose-500 hover:bg-rose-600 text-white font-display font-bold text-base cursor-pointer"
            >
              Waduh! Lanjutkan
            </button>
          ) : (
            <div className="py-2.5 px-3 rounded-xl bg-amber-100 border-2 border-[#2B2118] text-center text-xs font-extrabold text-[#2B2118]">
              Giliran {victim?.name} sedang jalan...
            </div>
          )}
        </div>
      </div>
    );
  }

  return null;
};

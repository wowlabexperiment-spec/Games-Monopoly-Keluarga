import React, { useState } from 'react';
import {
  ASSETS,
  BOARD_TILES,
  TRAP_CATALOG,
  TRAP_TYPES,
} from '../data/gameData';
import { ActiveModal, Player, PropertyState, TrapType } from '../types/game';
import { formatRupiah } from '../utils/format';
import { getResolvedAssetUrl } from '../utils/assetLoader';
import { PaperCutout } from './PaperCutout';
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
      <div className="absolute inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-[2cqw]">
        <div className="relative h-[88cqh] max-w-[90cqw] aspect-[1792/2400] rounded-[1.4cqw] overflow-hidden shadow-2xl">
          {!imgFailed ? (
            <img
              src={getResolvedAssetUrl(ASSETS.CARDS.asset)}
              alt="Kartu Sertifikat Aset"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="absolute inset-0 w-full h-full object-fill pointer-events-none"
            />
          ) : (
            <div className="absolute inset-0 bg-[#FAF6E8] border-4 border-[#2B2118] rounded-[1.4cqw]" />
          )}

          {/* Header Bar aligned to kartu asset.jpg red bar */}
          <div
            className="absolute left-[13%] right-[13%] top-[13%] h-[8%] flex items-center justify-center px-[1cqw] rounded-sm"
            style={{
              backgroundColor: tile.colorHex || '#EF4444',
            }}
          >
            <h3
              className="font-display text-white font-bold text-center leading-tight drop-shadow-[0_1.5px_0_rgba(0,0,0,0.65)] truncate"
              style={{ fontSize: 'clamp(10px, 1.35cqw, 18px)' }}
            >
              {tile.name}
            </h3>
          </div>

          {/* Inner Body Area */}
          <div className="absolute left-[14%] right-[14%] top-[24%] bottom-[11%] flex flex-col justify-between p-[0.9cqw] text-[#2B2118] overflow-y-auto">
            <div>
              <div
                className="text-center font-bold uppercase tracking-wider text-[#7A6652] mb-[0.4cqh]"
                style={{ fontSize: 'clamp(8px, 0.9cqw, 11px)' }}
              >
                {tile.colorGroup || tile.kind}
              </div>
              <p
                className="text-center text-[#4A3B2C] leading-snug mb-[1.1cqh]"
                style={{ fontSize: 'clamp(8px, 1cqw, 13px)' }}
              >
                {tile.description}
              </p>

              {(tile.kind === 'property' || tile.kind === 'utility') && (
                <div
                  className="bg-white/85 rounded-[0.8cqw] border border-[#D8CEB8] p-[0.9cqw] space-y-[0.5cqh]"
                  style={{ fontSize: 'clamp(8px, 1cqw, 13px)' }}
                >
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
                  <div className="pt-[0.4cqh] border-t border-[#E6DEC8] flex justify-between text-[#5C4B3B]">
                    <span>Biaya Upgrade</span>
                    <span className="font-bold tabular-nums">{formatRupiah(upgradeCost)}</span>
                  </div>
                </div>
              )}

              {owner && (
                <div
                  className="mt-[0.9cqh] flex items-center justify-center gap-[0.45cqw] font-bold"
                  style={{ fontSize: 'clamp(8px, 1cqw, 13px)' }}
                >
                  <span
                    className="w-[0.8cqw] h-[0.8cqw] min-w-[8px] min-h-[8px] rounded-full border border-[#2B2118]"
                    style={{ backgroundColor: owner.color }}
                  />
                  <span>
                    Milik {owner.name} (Level {prop.level})
                  </span>
                </div>
              )}

              {isBuy && isScolded && (
                <div
                  className="mt-[0.8cqh] p-[0.7cqw] rounded-[0.6cqw] bg-rose-100 border border-rose-400 text-rose-800 font-bold text-center"
                  style={{ fontSize: 'clamp(8px, 0.95cqw, 12px)' }}
                >
                  Lagi kena Omelan Tetangga! Tidak bisa beli aset putaran ini.
                </div>
              )}
            </div>

            {/* Action Buttons */}
            <div className="flex flex-col gap-[0.7cqh] pt-[0.8cqh]">
              {isBuy && !isLocalTurn && (
                <div
                  className="py-[0.9cqh] px-[1cqw] rounded-[0.8cqw] bg-amber-100 border border-[#2B2118] text-center font-extrabold text-[#2B2118]"
                  style={{ fontSize: 'clamp(8px, 1cqw, 13px)' }}
                >
                  Giliran {currentPlayer?.name} sedang jalan...
                </div>
              )}

              {isBuy && isLocalTurn && (
                <div className="flex gap-[0.6cqw]">
                  <button
                    type="button"
                    disabled={!canAffordBuy || isScolded}
                    onClick={() => onBuyProperty(tile.id)}
                    className="cartoon-btn flex-1 py-[0.85cqh] px-[0.8cqw] rounded-[0.8cqw] bg-emerald-500 hover:bg-emerald-600 disabled:bg-slate-300 disabled:text-slate-500 text-white font-extrabold inline-flex items-center justify-center gap-[0.35cqw] cursor-pointer disabled:cursor-not-allowed"
                    style={{ fontSize: 'clamp(8px, 1cqw, 13px)' }}
                  >
                    <Check className="w-[1.1cqw] h-[1.1cqw] shrink-0" />
                    <span className="truncate">Beli ({formatRupiah(price)})</span>
                  </button>
                  <button
                    type="button"
                    onClick={onSkipProperty}
                    className="cartoon-btn py-[0.85cqh] px-[0.9cqw] rounded-[0.8cqw] bg-white hover:bg-amber-50 text-[#2B2118] font-extrabold inline-flex items-center justify-center gap-[0.3cqw] cursor-pointer shrink-0"
                    style={{ fontSize: 'clamp(8px, 1cqw, 13px)' }}
                  >
                    <X className="w-[1.1cqw] h-[1.1cqw]" />
                    <span>Lewati</span>
                  </button>
                </div>
              )}

              {isUpgrade && !isLocalTurn && (
                <div
                  className="py-[0.9cqh] px-[1cqw] rounded-[0.8cqw] bg-amber-100 border border-[#2B2118] text-center font-extrabold text-[#2B2118]"
                  style={{ fontSize: 'clamp(8px, 1cqw, 13px)' }}
                >
                  Giliran {currentPlayer?.name} sedang jalan...
                </div>
              )}

              {isUpgrade && isLocalTurn && (
                <div className="flex gap-[0.6cqw]">
                  <button
                    type="button"
                    disabled={!canAffordUpgrade || currentLevel >= 3}
                    onClick={() => onUpgradeProperty(tile.id)}
                    className="cartoon-btn flex-1 py-[0.85cqh] px-[0.8cqw] rounded-[0.8cqw] bg-amber-400 hover:bg-amber-500 disabled:bg-slate-300 disabled:text-slate-500 text-[#2B2118] font-extrabold inline-flex items-center justify-center gap-[0.35cqw] cursor-pointer disabled:cursor-not-allowed"
                    style={{ fontSize: 'clamp(8px, 1cqw, 13px)' }}
                  >
                    <ArrowUpCircle className="w-[1.1cqw] h-[1.1cqw] shrink-0" />
                    <span className="truncate">
                      Upgrade Lv.{nextLevel} ({formatRupiah(upgradeCost)})
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={onSkipProperty}
                    className="cartoon-btn py-[0.85cqh] px-[0.9cqw] rounded-[0.8cqw] bg-white hover:bg-amber-50 text-[#2B2118] font-extrabold cursor-pointer shrink-0"
                    style={{ fontSize: 'clamp(8px, 1cqw, 13px)' }}
                  >
                    Nanti
                  </button>
                </div>
              )}

              {isInspect && (
                <button
                  type="button"
                  onClick={onCloseModal}
                  className="cartoon-btn w-full py-[0.85cqh] px-[1cqw] rounded-[0.8cqw] bg-orange-500 hover:bg-orange-600 text-white font-extrabold cursor-pointer"
                  style={{ fontSize: 'clamp(9px, 1.05cqw, 14px)' }}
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

  // 2. DRAMA KELUARGA OR REZEKI NOMPLOK CARD (active draw OR inspect)
  if (modal.type === 'card' || modal.type === 'card_inspect') {
    const isInspectCard = modal.type === 'card_inspect';
    const isDrama = modal.card.deck === 'drama';
    const cardBg = getResolvedAssetUrl(
      isDrama ? ASSETS.CARDS.drama : ASSETS.CARDS.rezeki
    );
    const player = players.find((p) => p.id === modal.playerId);

    return (
      <div className="absolute inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-[2cqw]">
        <div className="relative h-[88cqh] max-w-[90cqw] aspect-[1792/2400] rounded-[1.4cqw] overflow-hidden shadow-2xl">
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
              className={`absolute inset-0 border-4 border-[#2B2118] rounded-[1.4cqw] ${
                isDrama ? 'bg-orange-100' : 'bg-emerald-100'
              }`}
            />
          )}

          <div
            className={`absolute left-[13%] right-[13%] bottom-[10%] flex flex-col justify-between p-[1cqw] text-[#2B2118] overflow-y-auto ${
              isDrama ? 'top-[42%]' : 'top-[47%]'
            }`}
          >
            <div className="text-center space-y-[0.8cqh]">
              <div
                className="font-extrabold uppercase tracking-wider text-[#6B5847]"
                style={{ fontSize: 'clamp(8px, 0.95cqw, 12px)' }}
              >
                {isDrama ? 'Kartu Drama Keluarga' : 'Kartu Rezeki Nomplok'} · {player?.name}
              </div>
              <h3
                className="font-display font-bold leading-snug text-[#2B2118]"
                style={{ fontSize: 'clamp(11px, 1.4cqw, 18px)' }}
              >
                {modal.card.title}
              </h3>
              <p
                className="text-[#4A3B2C] leading-snug"
                style={{ fontSize: 'clamp(9px, 1.08cqw, 14px)' }}
              >
                {modal.card.description}
              </p>

              {modal.card.amount && (
                <div
                  className={`inline-block mt-[0.5cqh] px-[1.1cqw] py-[0.5cqh] rounded-[0.8cqw] border-[1.5px] border-[#2B2118] font-extrabold tabular-nums ${
                    isDrama
                      ? 'bg-rose-500 text-white'
                      : 'bg-emerald-500 text-white'
                  }`}
                  style={{ fontSize: 'clamp(9px, 1.15cqw, 15px)' }}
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

            {isInspectCard ? (
              <button
                type="button"
                onClick={onCloseModal}
                className="cartoon-btn w-full py-[1cqh] px-[1.2cqw] rounded-[0.9cqw] bg-orange-500 hover:bg-orange-600 text-white font-display font-bold cursor-pointer"
                style={{ fontSize: 'clamp(10px, 1.25cqw, 16px)' }}
              >
                Tutup
              </button>
            ) : isLocalTurn ? (
              <button
                type="button"
                onClick={onResolveCard}
                className={`cartoon-btn w-full py-[1cqh] px-[1.2cqw] rounded-[0.9cqw] text-white font-display font-bold cursor-pointer inline-flex items-center justify-center gap-[0.5cqw] ${
                  isDrama
                    ? 'bg-orange-600 hover:bg-orange-700'
                    : 'bg-emerald-600 hover:bg-emerald-700'
                }`}
                style={{ fontSize: 'clamp(10px, 1.25cqw, 16px)' }}
              >
                <Sparkles className="w-[1.2cqw] h-[1.2cqw]" />
                <span>{isDrama ? 'Terima Nasib!' : 'Klaim Rezeki!'}</span>
              </button>
            ) : (
              <div
                className="py-[0.9cqh] px-[1cqw] rounded-[0.8cqw] bg-amber-100 border border-[#2B2118] text-center font-extrabold text-[#2B2118]"
                style={{ fontSize: 'clamp(8px, 1.05cqw, 13px)' }}
              >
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
      <div className="absolute inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-[2cqw]">
        <div className="cartoon-box bg-[#FFFDF7] rounded-[1.5cqw] w-[min(68cqw,620px)] max-h-[88cqh] overflow-y-auto p-[1.8cqw] text-[#2B2118]">
          <div className="flex items-center justify-between border-b border-[#EFE2CC] pb-[1.2cqh] mb-[1.5cqh]">
            <div className="flex items-center gap-[1cqw]">
              <div className="w-[3.4cqw] h-[3.4cqw] min-w-[28px] min-h-[28px] rounded-[0.8cqw] bg-amber-400 border-[1.5px] border-[#2B2118] flex items-center justify-center">
                <ShoppingBag className="w-[1.8cqw] h-[1.8cqw] text-[#2B2118]" />
              </div>
              <div>
                <h3
                  className="font-display font-bold"
                  style={{ fontSize: 'clamp(12px, 1.5cqw, 19px)' }}
                >
                  Toko Kelontong Keluarga
                </h3>
                <p
                  className="text-[#6B5847]"
                  style={{ fontSize: 'clamp(9px, 1.05cqw, 13px)' }}
                >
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
                className="p-[0.5cqw] rounded-[0.7cqw] hover:bg-amber-100 cursor-pointer"
                aria-label="Tutup toko"
              >
                <X className="w-[1.5cqw] h-[1.5cqw]" />
              </button>
            )}
          </div>

          {bagFull ? (
            <div
              className="p-[1.5cqw] rounded-[1cqw] bg-amber-100 border border-[#2B2118] text-center font-bold mb-[1.5cqh]"
              style={{ fontSize: 'clamp(10px, 1.15cqw, 14px)' }}
            >
              Tas perangkapmu sudah penuh (maksimal 2 perangkap)! Pasang dulu di papan pada giliranmu.
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-[1cqw] mb-[1.5cqh]">
              {TRAP_TYPES.map((tType) => {
                const meta = TRAP_CATALOG[tType];
                const canAfford = (player?.money || 0) >= meta.price;
                return (
                  <button
                    key={tType}
                    type="button"
                    disabled={!isLocalTurn || !canAfford || bagFull}
                    onClick={() => onBuyTrap(tType)}
                    className="cartoon-btn bg-white hover:bg-amber-50 disabled:opacity-50 rounded-[1cqw] p-[1cqw] flex items-center gap-[0.9cqw] text-left cursor-pointer disabled:cursor-not-allowed"
                  >
                    <div
                      className="w-[4.2cqw] h-[4.2cqw] min-w-[34px] min-h-[34px] rounded-full border-[1.5px] border-[#2B2118] shrink-0 flex items-center justify-center p-[0.3cqw] overflow-hidden"
                      style={{ backgroundColor: meta.badgeBg }}
                    >
                      <PaperCutout
                        src={meta.spriteUrl}
                        alt={meta.name}
                        className="w-full h-full"
                        withShadow={false}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div
                        className="font-bold text-[#2B2118]"
                        style={{ fontSize: 'clamp(10px, 1.15cqw, 14px)' }}
                      >
                        {meta.name}
                      </div>
                      <div
                        className="text-[#5C4B3B] leading-snug mb-[0.3cqh]"
                        style={{ fontSize: 'clamp(8px, 0.95cqw, 12px)' }}
                      >
                        {meta.effectText}
                      </div>
                      <div
                        className="font-extrabold text-emerald-700 tabular-nums"
                        style={{ fontSize: 'clamp(9px, 1.05cqw, 13px)' }}
                      >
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
              className="cartoon-btn w-full py-[1cqh] rounded-[0.9cqw] bg-slate-800 hover:bg-slate-900 text-white font-bold cursor-pointer"
              style={{ fontSize: 'clamp(10px, 1.15cqw, 14px)' }}
            >
              Selesai Belanja
            </button>
          ) : (
            <div
              className="py-[1cqh] px-[1.2cqw] rounded-[0.9cqw] bg-amber-100 border border-[#2B2118] text-center font-extrabold text-[#2B2118]"
              style={{ fontSize: 'clamp(9px, 1.05cqw, 13px)' }}
            >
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
      <div className="absolute inset-0 z-50 bg-black/65 backdrop-blur-[2px] flex items-center justify-center p-[2cqw]">
        <div className="cartoon-box bg-[#FFFDF7] rounded-[1.5cqw] w-[min(46cqw,420px)] max-h-[88cqh] overflow-y-auto p-[1.8cqw] text-center text-[#2B2118]">
          <div
            className="inline-flex items-center gap-[0.4cqw] font-extrabold text-rose-600 uppercase tracking-wider mb-[1cqh]"
            style={{ fontSize: 'clamp(9px, 1cqw, 13px)' }}
          >
            <Flame className="w-[1.2cqw] h-[1.2cqw]" />
            <span>Perangkap Terinjak!</span>
          </div>

          <div
            className="w-[8.5cqw] h-[8.5cqw] min-w-[64px] min-h-[64px] mx-auto rounded-full border-2 border-[#2B2118] shadow-[0_0.45cqh_0_#2B2118] flex items-center justify-center p-[0.6cqw] mb-[1.2cqh] overflow-hidden"
            style={{ backgroundColor: meta.badgeBg }}
          >
            <PaperCutout
              src={meta.spriteUrl}
              alt={meta.name}
              className="w-full h-full"
              withShadow={false}
            />
          </div>

          <h3
            className="font-display font-bold mb-[0.5cqh]"
            style={{ fontSize: 'clamp(13px, 1.65cqw, 22px)' }}
          >
            {meta.reactionTitle}
          </h3>
          <p
            className="font-bold text-[#6B5847] mb-[0.9cqh]"
            style={{ fontSize: 'clamp(9px, 1.05cqw, 13px)' }}
          >
            {victim?.name} kena jebakan {meta.name} milik {owner?.name}!
          </p>
          <p
            className="text-[#3E3125] bg-amber-50 border border-[#EADBC4] rounded-[0.9cqw] p-[1cqw] mb-[1.4cqh]"
            style={{ fontSize: 'clamp(9px, 1.15cqw, 14px)' }}
          >
            {modal.detail}
          </p>

          {isLocalTurn ? (
            <button
              type="button"
              onClick={onCloseModal}
              className="cartoon-btn w-full py-[1cqh] rounded-[0.9cqw] bg-rose-500 hover:bg-rose-600 text-white font-display font-bold cursor-pointer"
              style={{ fontSize: 'clamp(10px, 1.25cqw, 16px)' }}
            >
              Waduh! Lanjutkan
            </button>
          ) : (
            <div
              className="py-[1cqh] px-[1.2cqw] rounded-[0.9cqw] bg-amber-100 border border-[#2B2118] text-center font-extrabold text-[#2B2118]"
              style={{ fontSize: 'clamp(9px, 1.05cqw, 13px)' }}
            >
              Giliran {victim?.name} sedang jalan...
            </div>
          )}
        </div>
      </div>
    );
  }

  return null;
};

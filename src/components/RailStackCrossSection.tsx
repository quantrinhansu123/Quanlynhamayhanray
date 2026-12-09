import React from 'react';
import {
  calculateYardCapacity,
  getCurrentTopTier,
  getTierCapacities,
} from '../types/rail';

interface RailStackCrossSectionProps {
  sectionLabel: string;
  baseCount: number;
  tiers: number;
  currentCount: number;
  accentVariant?: 'rail25m' | 'lwr';
  highlightTopTier?: boolean;
}

/**
 * Mặt cắt ngang bãi xếp ray hình thang cân (lớp trên = lớp dưới - 1)
 * Theo bản vẽ SECTION 1-1 (ray 25m) và SECTION 3-3 (ray dài LWR)
 */
export const RailStackCrossSection: React.FC<RailStackCrossSectionProps> = ({
  sectionLabel,
  baseCount,
  tiers,
  currentCount,
  accentVariant = 'rail25m',
  highlightTopTier = true,
}) => {
  const safeTiers = Math.min(Math.max(1, tiers), Math.max(1, baseCount));
  const capacity = calculateYardCapacity(baseCount, safeTiers);
  const tierCaps = getTierCapacities(baseCount, safeTiers);
  const topTier = getCurrentTopTier(currentCount, baseCount, safeTiers);

  // Tính kích thước vật lý tương ứng tỉ lệ bản vẽ (103 rails = 15.300m, 11 layers = 1.970m)
  const estWidthM = (baseCount * 0.1485).toFixed(3);
  const estHeightM = (safeTiers * 0.179).toFixed(3);

  const svgWidth = 920;
  const padLeft = 68;
  const padRight = 32;
  const padTop = 36;
  const padBottom = 46;
  const usableWidth = svgWidth - padLeft - padRight;

  // Co giãn kích thước mỗi ô ray để vừa khít dù baseCount = 18 hay 103
  const cellW = Math.min(28, usableWidth / baseCount);
  const cellH = Math.min(22, Math.max(11, cellW * 0.92));
  const totalStackWidth = cellW * baseCount;
  const startX = padLeft + (usableWidth - totalStackWidth) / 2;
  const stackHeight = cellH * safeTiers;
  const svgHeight = padTop + stackHeight + padBottom;

  const filledColor = accentVariant === 'rail25m' ? '#1e3a8a' : '#0f766e';
  const topTierColor = '#d97706';
  const emptyStroke = '#cbd5e1';
  const detailedProfile = cellW >= 12;

  // Xây dựng danh sách vị trí từng thanh ray từ tầng 1 (dưới cùng) lên tầng cao nhất
  let runningIdx = 0;
  const tierRows = tierCaps.map((cap, tierIdx) => {
    const tierNumber = tierIdx + 1;
    const y = padTop + (safeTiers - 1 - tierIdx) * cellH;
    const rowOffsetX = startX + ((baseCount - cap) * cellW) / 2;

    const slots = Array.from({ length: cap }, (_, posIdx) => {
      const globalIdx = runningIdx + posIdx;
      const occupied = globalIdx < currentCount;
      const isActiveTop = highlightTopTier && occupied && tierNumber === topTier;
      return {
        key: `${tierNumber}-${posIdx}`,
        x: rowOffsetX + posIdx * cellW,
        y,
        occupied,
        isActiveTop,
      };
    });
    runningIdx += cap;
    return { tierNumber, cap, y, slots };
  });

  const fillPercent = capacity > 0 ? Math.round((currentCount / capacity) * 100) : 0;

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-4 pb-3 border-b border-slate-100">
        <div>
          <h4 className="text-sm font-semibold text-slate-900">{sectionLabel}</h4>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            Lớp đáy {baseCount} thanh · {safeTiers} tầng (lớp trên = lớp dưới − 1) · Sức chứa{' '}
            {capacity.toLocaleString('vi-VN')} thanh
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs text-slate-600 tabular-nums">
          <span className="inline-flex items-center gap-1.5">
            <span
              className="w-2.5 h-2.5 rounded-xs inline-block"
              style={{ backgroundColor: filledColor }}
            />
            Đang lưu bãi ({currentCount.toLocaleString('vi-VN')})
          </span>
          {highlightTopTier && topTier > 0 && (
            <span className="inline-flex items-center gap-1.5">
              <span
                className="w-2.5 h-2.5 rounded-xs inline-block"
                style={{ backgroundColor: topTierColor }}
              />
              Tầng lấy LIFO (Tầng {topTier})
            </span>
          )}
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs border border-slate-300 bg-slate-50 inline-block" />
            Trống ({(capacity - currentCount).toLocaleString('vi-VN')})
          </span>
          <span className="font-mono font-semibold text-slate-900">{fillPercent}%</span>
        </div>
      </div>

      <p className="mt-3 text-xs text-slate-600 sm:hidden">Vuốt ngang để xem toàn bộ mặt cắt.</p>
      <div className="mt-2 overflow-x-auto sm:mt-4" tabIndex={0} role="region" aria-label={`Mặt cắt ${sectionLabel}`}>
        <svg
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          className="w-full h-auto min-w-[640px]"
          role="img"
          aria-label={`Sơ đồ mặt cắt bãi xếp ray ${sectionLabel}`}
        >
          {/* Tiêu đề bản vẽ kỹ thuật */}
          <text
            x={svgWidth / 2}
            y={18}
            textAnchor="middle"
            fill="#334155"
            fontSize="11"
            fontWeight="600"
            fontFamily="JetBrains Mono, monospace"
          >
            {sectionLabel.toUpperCase()} — {baseCount} RAILS BASE × {safeTiers} LAYERS
          </text>

          {/* Nền đỡ dầm kê bãi */}
          <line
            x1={startX - 8}
            y1={padTop + stackHeight + 2}
            x2={startX + totalStackWidth + 8}
            y2={padTop + stackHeight + 2}
            stroke="#475569"
            strokeWidth="2"
          />

          {/* Đường kích thước chiều cao bên trái */}
          <line
            x1={32}
            y1={padTop}
            x2={32}
            y2={padTop + stackHeight}
            stroke="#64748b"
            strokeWidth="1"
          />
          <line x1={27} y1={padTop} x2={37} y2={padTop} stroke="#64748b" strokeWidth="1" />
          <line
            x1={27}
            y1={padTop + stackHeight}
            x2={37}
            y2={padTop + stackHeight}
            stroke="#64748b"
            strokeWidth="1"
          />
          <text
            x={20}
            y={padTop + stackHeight / 2}
            textAnchor="middle"
            fill="#475569"
            fontSize="10"
            fontFamily="JetBrains Mono, monospace"
            transform={`rotate(-90 20 ${padTop + stackHeight / 2})`}
          >
            {safeTiers} layers ≈ {estHeightM}m
          </text>

          {/* Đường kích thước chiều rộng bên dưới */}
          <line
            x1={startX}
            y1={padTop + stackHeight + 22}
            x2={startX + totalStackWidth}
            y2={padTop + stackHeight + 22}
            stroke="#64748b"
            strokeWidth="1"
          />
          <line
            x1={startX}
            y1={padTop + stackHeight + 17}
            x2={startX}
            y2={padTop + stackHeight + 27}
            stroke="#64748b"
            strokeWidth="1"
          />
          <line
            x1={startX + totalStackWidth}
            y1={padTop + stackHeight + 17}
            x2={startX + totalStackWidth}
            y2={padTop + stackHeight + 27}
            stroke="#64748b"
            strokeWidth="1"
          />
          <text
            x={startX + totalStackWidth / 2}
            y={padTop + stackHeight + 37}
            textAnchor="middle"
            fill="#475569"
            fontSize="10.5"
            fontFamily="JetBrains Mono, monospace"
          >
            {baseCount} rails ≈ {estWidthM}m
          </text>

          {/* Các tầng ray */}
          {tierRows.map((row) => (
            <g key={row.tierNumber}>
              {/* Nhãn tầng nhỏ bên trái cạnh đống ray */}
              <text
                x={56}
                y={row.y + cellH * 0.7}
                textAnchor="end"
                fill={row.tierNumber === topTier && highlightTopTier ? '#b45309' : '#94a3b8'}
                fontSize="9"
                fontWeight={row.tierNumber === topTier ? '600' : '400'}
                fontFamily="JetBrains Mono, monospace"
              >
                T{row.tierNumber}
              </text>

              {/* Thanh ngang đệm gỗ mỏng giữa các tầng */}
              <line
                x1={row.slots[0]?.x ?? startX}
                y1={row.y + cellH - 0.5}
                x2={(row.slots[row.slots.length - 1]?.x ?? startX) + cellW}
                y2={row.y + cellH - 0.5}
                stroke="#e2e8f0"
                strokeWidth="0.75"
              />

              {row.slots.map((slot) => {
                const fill = slot.occupied
                  ? slot.isActiveTop
                    ? topTierColor
                    : filledColor
                  : '#f8fafc';
                const stroke = slot.occupied
                  ? slot.isActiveTop
                    ? '#92400e'
                    : '#0f172a'
                  : emptyStroke;

                if (!detailedProfile) {
                  // Chế độ tỉ lệ lớn (vd: 103 thanh/hàng): hình học thanh gọn sắc nét
                  return (
                    <rect
                      key={slot.key}
                      x={slot.x + 0.6}
                      y={slot.y + 1}
                      width={Math.max(2, cellW - 1.2)}
                      height={Math.max(4, cellH - 2.2)}
                      rx={0.6}
                      fill={fill}
                      stroke={stroke}
                      strokeWidth={0.45}
                    />
                  );
                }

                // Chế độ biên dạng ray UIC60 thực tế (nấm ray + bụng ray + đế ray)
                const cx = slot.x + cellW / 2;
                const footW = cellW * 0.78;
                const headW = cellW * 0.48;
                const webW = cellW * 0.18;
                const topY = slot.y + 2;
                const botY = slot.y + cellH - 1.5;
                const h = botY - topY;
                const headH = h * 0.28;
                const footH = h * 0.2;

                const d = [
                  `M ${cx - headW / 2} ${topY}`,
                  `L ${cx + headW / 2} ${topY}`,
                  `L ${cx + headW / 2} ${topY + headH}`,
                  `L ${cx + webW / 2} ${topY + headH + 1}`,
                  `L ${cx + webW / 2} ${botY - footH}`,
                  `L ${cx + footW / 2} ${botY - footH}`,
                  `L ${cx + footW / 2} ${botY}`,
                  `L ${cx - footW / 2} ${botY}`,
                  `L ${cx - footW / 2} ${botY - footH}`,
                  `L ${cx - webW / 2} ${botY - footH}`,
                  `L ${cx - webW / 2} ${topY + headH + 1}`,
                  `L ${cx - headW / 2} ${topY + headH}`,
                  'Z',
                ].join(' ');

                return (
                  <path
                    key={slot.key}
                    d={d}
                    fill={fill}
                    stroke={stroke}
                    strokeWidth={0.7}
                  />
                );
              })}
            </g>
          ))}
        </svg>
      </div>
    </div>
  );
};

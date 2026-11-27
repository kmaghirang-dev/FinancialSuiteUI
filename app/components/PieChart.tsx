'use client';
import { useState } from 'react';

export interface PieSlice {
    key: string;
    label: string;
    value: number;
    detail?: string;
}

interface Props {
    title: string;
    slices: PieSlice[];
    format: (value: number) => string;
    emptyMessage: string;
    // Shown in the middle of the ring, e.g. the total.
    centerLabel?: string;
    centerValue?: string;
    // The largest slices get their own color; the rest are summed into "Other".
    maxSlices?: number;
}

// Validated categorical order (fixed, never cycled); "Other" is a neutral gray.
const COLORS = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#008300', '#6250d6'];
const OTHER_COLOR = '#9aa4ae';
const SIZE = 220;
const RADIUS = 104;
const INNER = 66;

const point = (angle: number, radius: number) => [SIZE / 2 + radius * Math.sin(angle), SIZE / 2 - radius * Math.cos(angle)];

// A ring segment from angle a0 to a1 (radians, clockwise from 12 o'clock).
const arcPath = (a0: number, a1: number) => {
    const large = a1 - a0 > Math.PI ? 1 : 0;
    const [x0, y0] = point(a0, RADIUS);
    const [x1, y1] = point(a1, RADIUS);
    const [x2, y2] = point(a1, INNER);
    const [x3, y3] = point(a0, INNER);
    return `M ${x0} ${y0} A ${RADIUS} ${RADIUS} 0 ${large} 1 ${x1} ${y1} L ${x2} ${y2} A ${INNER} ${INNER} 0 ${large} 0 ${x3} ${y3} Z`;
};

// Share of a whole as a ring, with a legend that lists every slice's value and share (so color is never the only cue).
const PieChart = ({ title, slices, format, emptyMessage, centerLabel, centerValue, maxSlices = COLORS.length }: Props) => {
    const [active, setActive] = useState<number | null>(null);

    const sorted = slices.filter((s) => s.value > 0).sort((a, b) => b.value - a.value);
    const shown = sorted.length > maxSlices ? sorted.slice(0, maxSlices - 1) : sorted;
    const rest = sorted.slice(shown.length);
    const items = [
        ...shown.map((s, i) => ({ ...s, color: COLORS[i % COLORS.length] })),
        ...(rest.length ? [{ key: '__other', label: `Other (${rest.length})`, value: rest.reduce((sum, s) => sum + s.value, 0), detail: rest.map((s) => s.label).join(', '), color: OTHER_COLOR }] : [])
    ];
    const total = items.reduce((sum, s) => sum + s.value, 0);

    let angle = 0;
    const arcs = items.map((item) => {
        const start = angle;
        angle += (item.value / total) * Math.PI * 2;
        return { item, start, end: angle };
    });

    const activeItem = active !== null ? items[active] : null;

    return (
        <div className="pie-chart">
            <h5 className="mt-0 mb-3">{title}</h5>
            {total === 0 ? (
                <div className="trend-chart-empty">{emptyMessage}</div>
            ) : (
                <div className="pie-chart-body">
                    <div className="pie-chart-plot" onMouseLeave={() => setActive(null)}>
                        <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={`${title} pie chart`}>
                            {arcs.length === 1 ? (
                                <circle cx={SIZE / 2} cy={SIZE / 2} r={(RADIUS + INNER) / 2} fill="none" stroke={arcs[0].item.color} strokeWidth={RADIUS - INNER} />
                            ) : (
                                arcs.map(({ item, start, end }, index) => (
                                    <path
                                        key={item.key}
                                        d={arcPath(start, end)}
                                        fill={item.color}
                                        className={`pie-chart-slice ${active !== null && active !== index ? 'is-dimmed' : ''}`}
                                        tabIndex={0}
                                        aria-label={`${item.label}: ${format(item.value)}, ${((item.value / total) * 100).toFixed(1)}%`}
                                        onMouseEnter={() => setActive(index)}
                                        onFocus={() => setActive(index)}
                                        onBlur={() => setActive(null)}
                                    />
                                ))
                            )}
                        </svg>
                        <div className="pie-chart-center" aria-hidden>
                            {activeItem ? (
                                <>
                                    <div className="pie-chart-center-label">{activeItem.label}</div>
                                    <div className="pie-chart-center-value">{format(activeItem.value)}</div>
                                    <div className="pie-chart-center-label">{((activeItem.value / total) * 100).toFixed(1)}%</div>
                                </>
                            ) : (
                                <>
                                    {centerLabel && <div className="pie-chart-center-label">{centerLabel}</div>}
                                    <div className="pie-chart-center-value">{centerValue ?? format(total)}</div>
                                </>
                            )}
                        </div>
                    </div>
                    <ul className="pie-chart-legend">
                        {items.map((item, index) => (
                            <li key={item.key} className={active === index ? 'is-active' : undefined} onMouseEnter={() => setActive(index)} onMouseLeave={() => setActive(null)} title={item.detail}>
                                <span className="pie-chart-swatch" style={{ background: item.color }} />
                                <span className="pie-chart-legend-name">{item.label}</span>
                                <span className="pie-chart-legend-value">{format(item.value)}</span>
                                <span className="pie-chart-legend-share">{((item.value / total) * 100).toFixed(1)}%</span>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </div>
    );
};

export default PieChart;

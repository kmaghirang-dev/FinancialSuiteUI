import { Tag } from 'primereact/tag';
import { classNames } from 'primereact/utils';
import { formatPeso, formatSignedPeso } from '@/app/components/credit-card/format';
import { LoanPeriodStatus, LoanStatus } from '@/app/services/loan.service';
import { DURATION_COLORS, LOAN_STATUS, PERIOD_STATUS, durationColor, durationLabel } from './loanFormat';

// The loan's term as a colored pill; the color says how long the loan runs.
export const DurationBadge = ({ bracket, text }: { bracket: number; text: string }) => (
    <span className="loan-duration-badge" style={{ background: durationColor(bracket) }} title={`Duration: ${durationLabel(bracket)}`}>
        {text}
    </span>
);

export const DurationLegend = () => (
    <div className="flex flex-wrap align-items-center gap-2 text-sm" aria-label="Duration color legend">
        <span className="text-color-secondary mr-1">Duration:</span>
        {DURATION_COLORS.map((_, bracket) => (
            <span key={bracket} className="loan-duration-badge loan-duration-badge-sm" style={{ background: durationColor(bracket) }}>
                {durationLabel(bracket)}
            </span>
        ))}
    </div>
);

export const PeriodStatusTag = ({ status }: { status: LoanPeriodStatus }) => {
    const meta = PERIOD_STATUS[status];
    return <Tag value={meta.label} icon={meta.icon} className={`loan-status-tag ${meta.className}`} rounded />;
};

export const LoanStatusTag = ({ status }: { status: LoanStatus }) => {
    const meta = LOAN_STATUS[status];
    return <Tag value={meta.label} severity={meta.severity} className={meta.severity ? undefined : 'debt-tag-pending'} rounded />;
};

// "2 months + ₱20.00", "₱500.00", "1 month": the amount in whole monthly payments plus what is left over.
export const monthsOf = (amount: number, monthlyAmortization: number) => {
    const cents = Math.round(Math.abs(amount) * 100);
    const monthCents = Math.round(monthlyAmortization * 100);
    const months = monthCents > 0 ? Math.floor(cents / monthCents) : 0;
    const leftover = (cents - months * monthCents) / 100;
    const monthText = months > 0 ? `${months} month${months === 1 ? '' : 's'}` : '';
    if (leftover === 0) return monthText;
    return monthText ? `${monthText} + ${formatPeso(leftover)}` : formatPeso(leftover);
};

// Everything paid − everything due so far, in one field: "+₱100 ahead" over "2 months + ₱20", the same when behind.
// Positive = ahead (green), negative = behind (red).
export const AheadBehind = ({ value, monthlyAmortization, inline }: { value: number; monthlyAmortization: number; inline?: boolean }) => {
    const tone = value > 0 ? 'debt-down' : value < 0 ? 'debt-up' : 'debt-neutral';
    if (value === 0) return <span className={tone}>On track</span>;
    const months = monthsOf(value, monthlyAmortization);
    return (
        <span className={classNames('flex', inline ? 'flex-wrap align-items-baseline gap-2' : 'flex-column')}>
            <span className={tone}>
                {formatSignedPeso(value)} {value > 0 ? 'ahead' : 'behind'}
            </span>
            {months && <span className={classNames(tone, 'loan-ahead-months')}>{months}</span>}
        </span>
    );
};

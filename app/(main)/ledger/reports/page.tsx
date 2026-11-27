'use client';
import { ReactNode, useCallback, useEffect, useState } from 'react';
import { Button } from 'primereact/button';
import { Dropdown } from 'primereact/dropdown';
import BarChart from '@/app/components/BarChart';
import PageHeader from '@/app/components/PageHeader';
import { formatCompactPeso, formatPeso, formatSignedPeso } from '@/app/components/credit-card/format';
import BreakdownTable from '@/app/components/ledger/BreakdownTable';
import { monthName, percentChange } from '@/app/components/ledger/ledgerFormat';
import { LedgerReport, LedgerTotals, ledgerService } from '@/app/services/ledger.service';
import { useToast } from '@/layout/context/toastcontext';

type Tone = 'down' | 'up' | 'neutral';

const SummaryCard = ({ label, icon, value, hint, tone = 'neutral' }: { label: string; icon: string; value: ReactNode; hint?: ReactNode; tone?: Tone }) => (
    <div className="col-12 md:col-6 xl:col-3">
        <div className={`card h-full mb-0 debt-summary-card tone-${tone}`}>
            <div className="debt-summary-label">
                <i className={icon} aria-hidden />
                {label}
            </div>
            <div className="debt-summary-value">{value}</div>
            {hint && <div className="debt-summary-hint">{hint}</div>}
        </div>
    </div>
);

// "12.5% more than Oct 2026" / "No data for Oct 2026"
const comparison = (current: number, previous: number, previousLabel: string) => {
    const change = percentChange(current, previous);
    if (change === null) return current === 0 ? `Nothing in ${previousLabel} either` : `Nothing in ${previousLabel}`;
    if (Math.abs(change) < 0.05) return `Same as ${previousLabel}`;
    return `${Math.abs(change).toFixed(1)}% ${change > 0 ? 'more' : 'less'} than ${previousLabel} (${formatPeso(previous)})`;
};

const CURRENT_YEAR = new Date().getFullYear();
const YEARS = Array.from({ length: 8 }, (_, i) => CURRENT_YEAR + 1 - i);
const MONTH_OPTIONS = [{ label: 'Whole year', value: 0 }, ...Array.from({ length: 12 }, (_, i) => ({ label: monthName(i + 1, 'long'), value: i + 1 }))];

// Money in vs money out from actual ledger rows only. Recurring rows are ordinary rows, so each peso is counted once;
// upcoming recurring charges never add to these totals.
const LedgerReportsPage = () => {
    const { showError } = useToast();
    const [year, setYear] = useState(CURRENT_YEAR);
    const [month, setMonth] = useState(new Date().getMonth() + 1);
    const [report, setReport] = useState<LedgerReport | null>(null);
    const [loading, setLoading] = useState(true);

    const load = useCallback(() => {
        setLoading(true);
        ledgerService
            .getReport(year, month || null)
            .then(setReport)
            .catch(showError)
            .finally(() => setLoading(false));
    }, [year, month, showError]);

    useEffect(load, [load]);

    const step = (delta: number) => {
        if (!month) {
            setYear((y) => y + delta);
            return;
        }
        const date = new Date(year, month - 1 + delta, 1);
        setYear(date.getFullYear());
        setMonth(date.getMonth() + 1);
    };

    const periodLabel = month ? `${monthName(month, 'long')} ${year}` : `${year}`;
    const previousLabel = month ? `${monthName(month === 1 ? 12 : month - 1)} ${month === 1 ? year - 1 : year}` : `${year - 1}`;
    const period: LedgerTotals = report?.period ?? { totalIncome: 0, totalExpenses: 0, netCashFlow: 0, recurringExpenses: 0, recurringIncome: 0 };
    const previous: LedgerTotals = report?.previousPeriod ?? period;
    const oneTime = period.totalExpenses - period.recurringExpenses;
    const months = report?.months ?? [];
    const hasMonthData = months.some((m) => m.totalIncome || m.totalExpenses);

    return (
        <>
            <PageHeader
                title="Personal Ledger"
                description="Where your money came from and where it went. Every figure comes from your actual transactions."
                icon="pi pi-chart-bar"
                actions={
                    <div className="flex align-items-center gap-2">
                        <Button icon="pi pi-chevron-left" rounded text aria-label="Previous period" onClick={() => step(-1)} />
                        <Dropdown value={month} options={MONTH_OPTIONS} onChange={(e) => setMonth(e.value)} aria-label="Month" />
                        <Dropdown value={year} options={YEARS.map((y) => ({ label: String(y), value: y }))} onChange={(e) => setYear(e.value)} aria-label="Year" />
                        <Button icon="pi pi-chevron-right" rounded text aria-label="Next period" onClick={() => step(1)} />
                    </div>
                }
            />

            <div className="grid">
                <SummaryCard label="Money in" icon="pi pi-arrow-down-left" value={formatPeso(period.totalIncome)} hint={comparison(period.totalIncome, previous.totalIncome, previousLabel)} tone={period.totalIncome > 0 ? 'down' : 'neutral'} />
                <SummaryCard label="Money out" icon="pi pi-arrow-up-right" value={formatPeso(period.totalExpenses)} hint={comparison(period.totalExpenses, previous.totalExpenses, previousLabel)} tone={period.totalExpenses > 0 ? 'up' : 'neutral'} />
                <SummaryCard
                    label="Net cash flow"
                    icon="pi pi-wallet"
                    value={<span className="white-space-nowrap">{formatSignedPeso(period.netCashFlow)}</span>}
                    hint={period.netCashFlow >= 0 ? `Kept ${formatPeso(period.netCashFlow)} · ${periodLabel}` : `Spent ${formatPeso(-period.netCashFlow)} more than came in · ${periodLabel}`}
                    tone={period.netCashFlow > 0 ? 'down' : period.netCashFlow < 0 ? 'up' : 'neutral'}
                />
                <SummaryCard
                    label="One-time money out"
                    icon="pi pi-shopping-cart"
                    value={formatPeso(oneTime)}
                    hint={`plus ${formatPeso(period.recurringExpenses)} from recurring`}
                />
            </div>

            {loading && !report && <div className="card mt-3 text-color-secondary">Loading…</div>}

            <div className="grid mt-3">
                <div className="col-12 xl:col-6">
                    <div className="card h-full mb-0">
                        <BarChart
                            title={`Money in vs money out · ${year}`}
                            subtitle="Per month"
                            series={[
                                { key: 'income', label: 'Money in', className: 'bar-fill-down' },
                                { key: 'expenses', label: 'Money out', className: 'bar-fill-up' }
                            ]}
                            points={months.map((m) => ({
                                key: String(m.month),
                                label: monthName(m.month),
                                values: hasMonthData ? [m.totalIncome, m.totalExpenses] : [null, null],
                                tooltipTitle: `${monthName(m.month, 'long')} ${year}`,
                                tooltipDetail: `Net ${formatSignedPeso(m.netCashFlow)}`
                            }))}
                            emptyMessage={`No transactions in ${year}.`}
                            format={formatPeso}
                            formatTick={formatCompactPeso}
                        />
                    </div>
                </div>
                <div className="col-12 xl:col-6">
                    <div className="card h-full mb-0">
                        <BarChart
                            title={`Money out by type · ${year}`}
                            subtitle="One-time and recurring per month"
                            series={[
                                { key: 'oneTime', label: 'One-time', className: 'bar-fill-activity' },
                                { key: 'recurring', label: 'Recurring', className: 'bar-fill-payments' }
                            ]}
                            points={months.map((m) => ({
                                key: String(m.month),
                                label: monthName(m.month),
                                values: hasMonthData ? [m.totalExpenses - m.recurringExpenses, m.recurringExpenses] : [null, null],
                                tooltipTitle: `${monthName(m.month, 'long')} ${year}`,
                                tooltipDetail: `Total ${formatPeso(m.totalExpenses)}`
                            }))}
                            emptyMessage={`No expenses in ${year}.`}
                            format={formatPeso}
                            formatTick={formatCompactPeso}
                        />
                    </div>
                </div>
            </div>

            <h4 className="mt-5 mb-3">Money out · {periodLabel}</h4>
            <div className="grid">
                <div className="col-12 lg:col-4">
                    <BreakdownTable title="By category" rows={report?.expensesByCategory ?? []} emptyMessage="No expenses in this period." />
                </div>
                <div className="col-12 lg:col-4">
                    <BreakdownTable title="By specific item" rows={report?.expensesByDetail ?? []} emptyMessage="No expenses in this period." showCategory limit={10} />
                </div>
                <div className="col-12 lg:col-4">
                    <BreakdownTable title="By payment method" rows={report?.expensesByPaymentMethod ?? []} emptyMessage="No expenses in this period." />
                </div>
            </div>

            <h4 className="mt-5 mb-3">Money in · {periodLabel}</h4>
            <div className="grid">
                <div className="col-12 lg:col-4">
                    <BreakdownTable title="By source" rows={report?.incomeByCategory ?? []} emptyMessage="No income recorded in this period." barClassName="ledger-share-income" />
                </div>
                <div className="col-12 lg:col-4">
                    <BreakdownTable title="By specific item" rows={report?.incomeByDetail ?? []} emptyMessage="No income recorded in this period." showCategory barClassName="ledger-share-income" />
                </div>
                <div className="col-12 lg:col-4">
                    <BreakdownTable title="Received through" rows={report?.incomeByPaymentMethod ?? []} emptyMessage="No income recorded in this period." barClassName="ledger-share-income" />
                </div>
            </div>
        </>
    );
};

export default LedgerReportsPage;

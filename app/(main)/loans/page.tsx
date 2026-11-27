'use client';
import { ReactNode, useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from 'primereact/button';
import { Calendar } from 'primereact/calendar';
import { Column } from 'primereact/column';
import { DataTable } from 'primereact/datatable';
import { InputSwitch } from 'primereact/inputswitch';
import { ProgressBar } from 'primereact/progressbar';
import PageHeader from '@/app/components/PageHeader';
import { formatDate, formatMonth, formatPeso, today } from '@/app/components/credit-card/format';
import LoanDialog from '@/app/components/loan/LoanDialog';
import { AheadBehind, DurationBadge, DurationLegend, LoanStatusTag, PeriodStatusTag } from '@/app/components/loan/LoanBadges';
import { durationColor } from '@/app/components/loan/loanFormat';
import { Loan, LoanMonthRow, LoanOverview, loanService } from '@/app/services/loan.service';
import { useToast } from '@/layout/context/toastcontext';

const SummaryCard = ({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: ReactNode; tone?: 'down' | 'up' }) => (
    <div className="col-12 sm:col-6 xl:col-3">
        <div className={`card h-full mb-0 debt-summary-card ${tone ? `tone-${tone}` : ''}`}>
            <div className="debt-summary-label">{label}</div>
            <div className="debt-summary-value">{value}</div>
            {hint && <div className="debt-summary-hint">{hint}</div>}
        </div>
    </div>
);

const toMonthKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;

// Every loan with its progress, plus what is due across all loans in a selected month.
const LoansPage = () => {
    const router = useRouter();
    const { showError } = useToast();
    const [month, setMonth] = useState<Date>(today());
    const [includeArchived, setIncludeArchived] = useState(false);
    const [overview, setOverview] = useState<LoanOverview | null>(null);
    const [loading, setLoading] = useState(true);
    const [dialogOpen, setDialogOpen] = useState(false);

    const load = useCallback(() => {
        setLoading(true);
        loanService
            .getOverview(toMonthKey(month), includeArchived)
            .then(setOverview)
            .catch(showError)
            .finally(() => setLoading(false));
    }, [month, includeArchived, showError]);

    useEffect(load, [load]);

    const summary = overview?.summary;
    const monthData = overview?.month;

    const nameCell = (loan: Loan) => (
        <div className="flex flex-column gap-1">
            <span className="font-semibold">{loan.name}</span>
            <span className="text-xs text-color-secondary">
                {loan.loanTypeName}
                {loan.supportsAutoDeduction && <i className="pi pi-sync ml-2 text-xs" title="Advance is applied automatically" />}
                {!loan.isActive && ' · archived'}
            </span>
        </div>
    );

    const progressCell = (loan: Loan) => (
        <div style={{ minWidth: '9rem' }}>
            <div className="flex justify-content-between text-sm mb-1">
                <span>
                    <b>{loan.monthsPaid}</b> / {loan.termMonths} months
                </span>
                <span className="text-color-secondary">{loan.progressPercent}%</span>
            </div>
            <ProgressBar value={loan.progressPercent} showValue={false} style={{ height: '0.4rem' }} className="debt-progress" />
            <div className="text-xs text-color-secondary mt-1">{loan.remainingMonths} remaining</div>
        </div>
    );

    const nextDueCell = (loan: Loan) =>
        loan.nextDuePeriod === null ? (
            <span className="text-color-secondary">—</span>
        ) : (
            <div className="flex flex-column">
                <span>{formatPeso(loan.nextDueAmount)}</span>
                <span className="text-xs text-color-secondary">
                    Month {loan.nextDuePeriod} · {formatDate(loan.nextDueDate)}
                </span>
            </div>
        );

    const monthLoanCell = (row: LoanMonthRow) => (
        <div className="flex align-items-center gap-2">
            <span className="loan-duration-dot" style={{ background: durationColor(row.durationBracket) }} />
            <a
                href={`/loans/${row.loanId}`}
                onClick={(e) => {
                    e.preventDefault();
                    router.push(`/loans/${row.loanId}`);
                }}
            >
                {row.loanName}
            </a>
            <span className="text-xs text-color-secondary">
                {row.periodNumber}/{row.termMonths}
            </span>
        </div>
    );

    return (
        <>
            <PageHeader
                title="Loan Tracker"
                description="Every loan's monthly amortization, payments and advance. Overpayments become advance; auto-deduct loan types use it on each due date."
                icon="pi pi-building"
                actions={<Button label="Register loan" icon="pi pi-plus" onClick={() => setDialogOpen(true)} />}
            />

            <div className="grid">
                <SummaryCard label="Remaining balance" value={formatPeso(summary?.totalRemaining ?? 0)} hint={`${formatPeso(summary?.totalPaid ?? 0)} paid of ${formatPeso(summary?.totalBorrowed ?? 0)} borrowed`} />
                <SummaryCard label="Monthly obligation" value={formatPeso(summary?.monthlyObligation ?? 0)} hint={`${summary?.activeCount ?? 0} active · ${summary?.fullyPaidCount ?? 0} fully paid · ${summary?.inactiveCount ?? 0} inactive`} />
                <SummaryCard label="Advance balance" value={formatPeso(summary?.totalAdvanceBalance ?? 0)} hint="Paid ahead, not yet used" tone={(summary?.totalAdvanceBalance ?? 0) > 0 ? 'down' : undefined} />
                <SummaryCard
                    label="Overdue"
                    value={formatPeso(summary?.totalOverdue ?? 0)}
                    hint={summary?.behindCount ? `${summary.behindCount} loan${summary.behindCount === 1 ? '' : 's'} behind` : 'All due months covered'}
                    tone={(summary?.totalOverdue ?? 0) > 0 ? 'up' : 'down'}
                />
            </div>

            <div className="card mt-3">
                <div className="flex flex-wrap align-items-center justify-content-between gap-3 mb-3">
                    <h5 className="m-0">My loans</h5>
                    <div className="flex align-items-center gap-2">
                        <InputSwitch inputId="showArchived" checked={includeArchived} onChange={(e) => setIncludeArchived(!!e.value)} />
                        <label htmlFor="showArchived" className="text-sm">
                            Show archived
                        </label>
                    </div>
                </div>
                <DataTable
                    value={overview?.loans ?? []}
                    dataKey="loanId"
                    loading={loading}
                    size="small"
                    stripedRows
                    scrollable
                    emptyMessage="No loans yet. Register one to start tracking."
                    rowClassName={(loan: Loan) => (loan.isActive ? 'cursor-pointer' : 'cursor-pointer opacity-60')}
                    onRowClick={(e) => router.push(`/loans/${(e.data as Loan).loanId}`)}
                >
                    <Column header="Loan" body={nameCell} />
                    <Column header="Term" body={(loan: Loan) => <DurationBadge bracket={loan.durationBracket} text={loan.termDisplay} />} />
                    <Column header="Monthly" align="right" alignHeader="right" className="white-space-nowrap" body={(loan: Loan) => formatPeso(loan.monthlyAmortization)} />
                    <Column header="Months paid" body={progressCell} />
                    <Column header="Remaining balance" align="right" alignHeader="right" className="white-space-nowrap" body={(loan: Loan) => <span className="font-semibold">{formatPeso(loan.remainingBalance)}</span>} />
                    <Column header="Ahead / behind" className="white-space-nowrap" body={(loan: Loan) => <AheadBehind value={loan.aheadBehind} monthlyAmortization={loan.monthlyAmortization} />} />
                    <Column header="Next due" body={nextDueCell} />
                    <Column header="Status" body={(loan: Loan) => <LoanStatusTag status={loan.status} />} />
                </DataTable>
                <div className="mt-3">
                    <DurationLegend />
                </div>
            </div>

            <div className="card mt-3">
                <div className="flex flex-wrap align-items-center justify-content-between gap-3 mb-3">
                    <div>
                        <h5 className="m-0">Due in {monthData ? formatMonth(monthData.month) : '…'}</h5>
                        <p className="m-0 mt-1 text-sm text-color-secondary">Every loan month due in the selected month, and how it was covered (cash or advance).</p>
                    </div>
                    <Calendar value={month} onChange={(e) => e.value && setMonth(e.value as Date)} view="month" dateFormat="MM yy" showIcon aria-label="Month" className="w-full sm:w-14rem" />
                </div>
                <DataTable value={monthData?.rows ?? []} dataKey="loanId" loading={loading} size="small" stripedRows scrollable emptyMessage="Nothing due this month.">
                    <Column header="Loan" body={monthLoanCell} footer="Total" />
                    <Column header="Due date" body={(row: LoanMonthRow) => formatDate(row.dueDate)} />
                    <Column header="Required" align="right" alignHeader="right" body={(row: LoanMonthRow) => formatPeso(row.required)} footer={formatPeso(monthData?.totalRequired ?? 0)} />
                    <Column header="Cash paid" align="right" alignHeader="right" body={(row: LoanMonthRow) => formatPeso(row.cashPaid)} footer={formatPeso(monthData?.totalCashPaid ?? 0)} />
                    <Column header="Advance used" align="right" alignHeader="right" body={(row: LoanMonthRow) => (row.advanceUsed ? formatPeso(row.advanceUsed) : '—')} footer={formatPeso(monthData?.totalAdvanceUsed ?? 0)} />
                    <Column header="Still due" align="right" alignHeader="right" body={(row: LoanMonthRow) => <span className={row.stillDue > 0 ? 'debt-up' : ''}>{formatPeso(row.stillDue)}</span>} footer={formatPeso(monthData?.totalStillDue ?? 0)} />
                    <Column header="Status" body={(row: LoanMonthRow) => <PeriodStatusTag status={row.status} />} />
                </DataTable>
            </div>

            <LoanDialog visible={dialogOpen} loan={null} onHide={() => setDialogOpen(false)} onSaved={load} />
        </>
    );
};

export default LoansPage;

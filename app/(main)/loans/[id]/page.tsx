'use client';
import { ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { Button } from 'primereact/button';
import { Column } from 'primereact/column';
import { DataTable } from 'primereact/datatable';
import { ProgressBar } from 'primereact/progressbar';
import { ProgressSpinner } from 'primereact/progressspinner';
import { SelectButton } from 'primereact/selectbutton';
import { TabPanel, TabView } from 'primereact/tabview';
import { Tag } from 'primereact/tag';
import { classNames } from 'primereact/utils';
import ConfirmDialog from '@/app/components/ConfirmDialog';
import PageHeader from '@/app/components/PageHeader';
import { formatDate, formatPeso, formatSignedPeso, parseApiDate, today } from '@/app/components/credit-card/format';
import LoanAdjustmentDialog from '@/app/components/loan/LoanAdjustmentDialog';
import LoanDialog from '@/app/components/loan/LoanDialog';
import { AheadBehind, DurationBadge, LoanStatusTag, PeriodStatusTag } from '@/app/components/loan/LoanBadges';
import LoanPaymentDialog from '@/app/components/loan/LoanPaymentDialog';
import ReverseDeductionDialog from '@/app/components/loan/ReverseDeductionDialog';
import { LoanAdvanceAdjustment, LoanAdvanceDeduction, LoanDetail, LoanPayment, LoanPeriod, loanAdvanceAdjustmentService, loanPaymentService, loanService } from '@/app/services/loan.service';
import { useToast } from '@/layout/context/toastcontext';

// wide: a third of the row on large screens instead of a quarter.
const Stat = ({ label, value, hint, wide }: { label: string; value: ReactNode; hint?: ReactNode; wide?: boolean }) => (
    <div className={wide ? 'col-12 sm:col-6 xl:col-4' : 'col-12 sm:col-6 xl:col-3'}>
        <div className="card h-full mb-0">
            <div className="text-sm text-color-secondary mb-2">{label}</div>
            <div className="text-2xl font-semibold">{value}</div>
            {hint && <div className="text-sm text-color-secondary mt-1">{hint}</div>}
        </div>
    </div>
);

type Filter = 'all' | 'behind' | 'ahead' | 'upcoming';

const FILTERS: { label: string; value: Filter }[] = [
    { label: 'All', value: 'all' },
    { label: 'Behind', value: 'behind' },
    { label: 'Ahead', value: 'ahead' },
    { label: 'Upcoming', value: 'upcoming' }
];

const matches = (period: LoanPeriod, filter: Filter) => {
    switch (filter) {
        case 'behind':
            return period.status === 'Underpaid' || period.status === 'NotPaid';
        case 'ahead':
            return period.status === 'Overpaid' || period.status === 'CoveredByAdvance';
        case 'upcoming':
            return period.status === 'Upcoming';
        default:
            return true;
    }
};

// "3 · Mar 2026"
const monthLabel = (period: LoanPeriod) => `${period.periodNumber} · ${parseApiDate(period.dueDate).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })}`;

const Difference = ({ value }: { value: number | null }) =>
    value === null ? <span className="text-color-secondary">—</span> : <span className={classNames('white-space-nowrap', { 'debt-down font-semibold': value > 0, 'debt-up font-semibold': value < 0 })}>{value === 0 ? formatPeso(0) : formatSignedPeso(value)}</span>;

type Deleting = { kind: 'payment'; payment: LoanPayment } | { kind: 'adjustment'; adjustment: LoanAdvanceAdjustment } | { kind: 'archive' };

// Withdrawals in red with a minus, deposits in green with a plus; both on one line when a month has both.
const Adjusted = ({ withdrawn, deposited }: { withdrawn: number; deposited: number }) =>
    withdrawn === 0 && deposited === 0 ? (
        <span className="text-color-secondary">—</span>
    ) : (
        <div className="flex flex-column align-items-end white-space-nowrap">
            {withdrawn > 0 && <span className="debt-up">−{formatPeso(withdrawn)}</span>}
            {deposited > 0 && <span className="debt-down">+{formatPeso(deposited)}</span>}
        </div>
    );

// One loan: where it stands, how every month was covered, and its payment and advance history.
const LoanPage = () => {
    const id = useParams().id as string;
    const router = useRouter();
    const { showSuccess, showError } = useToast();
    const [loan, setLoan] = useState<LoanDetail | null>(null);
    const [loading, setLoading] = useState(true);
    const [tab, setTab] = useState(0);
    const [filter, setFilter] = useState<Filter>('all');
    const [editing, setEditing] = useState(false);
    const [paymentDialog, setPaymentDialog] = useState<{ payment: LoanPayment | null } | null>(null);
    const [adjustmentDialog, setAdjustmentDialog] = useState<{ adjustment: LoanAdvanceAdjustment | null } | null>(null);
    const [reversing, setReversing] = useState<LoanAdvanceDeduction | null>(null);
    const [deleting, setDeleting] = useState<Deleting | null>(null);
    const [busy, setBusy] = useState(false);

    const load = useCallback(() => {
        setLoading(true);
        loanService
            .getById(id)
            .then(setLoan)
            .catch((error) => {
                setLoan(null);
                showError(error);
            })
            .finally(() => setLoading(false));
    }, [id, showError]);

    useEffect(load, [load]);

    const periods = useMemo(() => (loan ? loan.periods.filter((p) => matches(p, filter)) : []), [loan, filter]);

    // The month due in the current calendar month, or the next one to come due.
    const thisMonth = useMemo(() => {
        if (!loan) return null;
        const now = today();
        return loan.periods.find((p) => parseApiDate(p.dueDate).getFullYear() === now.getFullYear() && parseApiDate(p.dueDate).getMonth() === now.getMonth()) ?? loan.periods.find((p) => p.isCurrent) ?? null;
    }, [loan]);

    const run = async (action: () => Promise<unknown>, message: string, after?: () => void) => {
        setBusy(true);
        try {
            await action();
            showSuccess(message);
            after ? after() : load();
        } catch (error) {
            showError(error);
        } finally {
            setBusy(false);
        }
    };

    const confirmDelete = () => {
        if (!deleting || !loan) return;
        const afterDelete = () => {
            setDeleting(null);
            load();
        };
        if (deleting.kind === 'payment') run(() => loanPaymentService.delete(deleting.payment.loanPaymentId), 'Payment deleted. The loan was recalculated.', afterDelete);
        else if (deleting.kind === 'adjustment')
            run(() => loanAdvanceAdjustmentService.delete(deleting.adjustment.loanAdvanceAdjustmentId), `${deleting.adjustment.type} deleted. The advance was recalculated.`, afterDelete);
        else run(() => loanService.delete(loan.loanId), `${loan.name} archived.`, () => router.push('/loans'));
    };

    const applyAdvance = () =>
        run(async () => {
            const count = await loanService.applyAdvance(id);
            if (count === 0) throw new Error('No due month is short, or there is no advance left to use.');
        }, 'Advance applied to the due months that were short.');

    if (loading && !loan)
        return (
            <div className="flex justify-content-center p-5">
                <ProgressSpinner style={{ width: '2.5rem', height: '2.5rem' }} />
            </div>
        );

    if (!loan)
        return (
            <div className="card text-color-secondary">
                This loan was not found. Go back to <Link href="/loans">Loan Tracker</Link>.
            </div>
        );

    const activeDeductions = loan.advanceDeductions.filter((d) => !d.isReversed).length;
    const canApplyAdvance = loan.isActive && loan.status !== 'Inactive' && loan.advanceBalance > 0 && loan.overdueAmount > 0;

    const paymentActions = (payment: LoanPayment) => (
        <div className="flex gap-1 justify-content-end">
            <Button icon="pi pi-pencil" rounded text aria-label="Edit payment" tooltip="Edit" tooltipOptions={{ position: 'top' }} onClick={() => setPaymentDialog({ payment })} />
            <Button icon="pi pi-trash" rounded text severity="danger" aria-label="Delete payment" tooltip="Delete" tooltipOptions={{ position: 'top' }} onClick={() => setDeleting({ kind: 'payment', payment })} />
        </div>
    );

    return (
        <>
            <PageHeader
                title={loan.name}
                description={`${loan.loanTypeName}${loan.paymentMethod ? ` · ${loan.paymentMethod}` : ''} · due every ${loan.paymentDueDay}${loan.supportsAutoDeduction ? ' · advance applied automatically on due dates' : ''}`}
                icon="pi pi-building"
                actions={
                    loan.isActive ? (
                        <>
                            {loan.status !== 'FullyPaid' && <Button label="Record payment" icon="pi pi-wallet" severity="success" onClick={() => setPaymentDialog({ payment: null })} />}
                            <Button label="Withdraw / deposit" icon="pi pi-arrow-right-arrow-left" outlined onClick={() => setAdjustmentDialog({ adjustment: null })} tooltip="Take money out of the advance, or put it back" tooltipOptions={{ position: 'bottom' }} />
                            {canApplyAdvance &&<Button label="Apply advance" icon="pi pi-forward" outlined loading={busy} onClick={applyAdvance} tooltip="Use the advance balance on due months that are still short" tooltipOptions={{ position: 'bottom' }} />}
                            <Button label="Edit" icon="pi pi-pencil" outlined onClick={() => setEditing(true)} />
                            <Button icon="pi pi-trash" severity="danger" outlined aria-label="Archive loan" tooltip="Archive" tooltipOptions={{ position: 'bottom' }} onClick={() => setDeleting({ kind: 'archive' })} />
                        </>
                    ) : (
                        <Button label="Restore loan" icon="pi pi-replay" loading={busy} onClick={() => run(() => loanService.setActive(id, true), `${loan.name} restored.`)} />
                    )
                }
            >
                <div className="flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
                    <Link href="/loans" className="text-sm">
                        <i className="pi pi-arrow-left text-xs mr-2" />
                        All loans
                    </Link>
                    <div className="flex align-items-center gap-2">
                        <DurationBadge bracket={loan.durationBracket} text={loan.termDisplay} />
                        <LoanStatusTag status={loan.status} />
                    </div>
                </div>
            </PageHeader>

            <div className="grid">
                <Stat
                    label="Monthly payment"
                    value={formatPeso(loan.monthlyAmortization)}
                    hint={loan.finalAmortization !== loan.monthlyAmortization ? `Last month ${formatPeso(loan.finalAmortization)}` : `Total ${formatPeso(loan.totalAmount)}`}
                />
                <Stat
                    label={thisMonth ? `This month (month ${thisMonth.periodNumber})` : 'This month'}
                    value={thisMonth ? <PeriodStatusTag status={thisMonth.status} /> : '—'}
                    hint={
                        thisMonth ? (
                            <>
                                Difference <Difference value={thisMonth.difference} /> · due {formatDate(thisMonth.dueDate)}
                            </>
                        ) : (
                            'No month due'
                        )
                    }
                />
                <Stat
                    label="Ahead / behind"
                    value={<AheadBehind value={loan.aheadBehind} monthlyAmortization={loan.monthlyAmortization} />}
                    hint={
                        loan.overdueAmount > 0
                            ? `${formatPeso(loan.overdueAmount)} overdue in ${loan.overdueMonths} month${loan.overdueMonths === 1 ? '' : 's'}`
                            : loan.totalWithdrawn || loan.totalDeposited
                            ? `Paid ${formatPeso(loan.totalPaid)} − withdrawn ${formatPeso(loan.totalWithdrawn)} + put back ${formatPeso(loan.totalDeposited)} − due so far ${formatPeso(loan.requiredToDate)}`
                            : `Paid ${formatPeso(loan.totalPaid)} − due so far ${formatPeso(loan.requiredToDate)}`
                    }
                />
                <Stat
                    label="Remaining balance"
                    value={formatPeso(loan.remainingBalance)}
                    hint={
                        <>
                            <ProgressBar value={loan.amountPaidPercent} showValue={false} style={{ height: '0.4rem' }} className="debt-progress my-2" />
                            {loan.amountPaidPercent}% of {formatPeso(loan.totalAmount)} paid
                        </>
                    }
                />
                <Stat wide label="Total loan months" value={loan.termMonths} hint={`${loan.termDisplay} · ${formatDate(loan.firstDueDate)} to ${formatDate(loan.lastDueDate)}`} />
                <Stat wide label="Months paid" value={loan.monthsPaid} hint={`${loan.progressPercent}% of the term fully covered`} />
                <Stat wide label="Remaining months" value={loan.remainingMonths} hint={loan.nextDuePeriod ? `Next: month ${loan.nextDuePeriod}, ${formatPeso(loan.nextDueAmount)} due ${formatDate(loan.nextDueDate)}` : 'Nothing left to pay'} />
            </div>

            <div className="card mt-3">
                <TabView activeIndex={tab} onTabChange={(e) => setTab(e.index)}>
                    <TabPanel header="Monthly breakdown" leftIcon="pi pi-calendar mr-2">
                        <div className="flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
                            <SelectButton value={filter} options={FILTERS} onChange={(e) => e.value && setFilter(e.value)} allowEmpty={false} aria-label="Filter months" />
                            <span className="text-sm text-color-secondary">The highlighted row is the next month to come due.</span>
                        </div>
                        <DataTable value={periods} dataKey="periodNumber" size="small" stripedRows scrollable scrollHeight="36rem" emptyMessage="No months match this filter." rowClassName={(p: LoanPeriod) => (p.isCurrent ? 'loan-current-row' : '')}>
                            <Column header="Month" body={monthLabel} className="white-space-nowrap" />
                            <Column header="Due date" body={(p: LoanPeriod) => formatDate(p.dueDate)} className="white-space-nowrap" />
                            <Column header="Required" align="right" alignHeader="right" body={(p: LoanPeriod) => formatPeso(p.required)} />
                            <Column header="Cash paid" align="right" alignHeader="right" body={(p: LoanPeriod) => (p.cashPaid ? formatPeso(p.cashPaid) : '—')} />
                            <Column header="Advance used" align="right" alignHeader="right" body={(p: LoanPeriod) => (p.advanceUsed ? formatPeso(p.advanceUsed) : '—')} />
                            <Column header="Difference" align="right" alignHeader="right" body={(p: LoanPeriod) => <Difference value={p.difference} />} />
                            <Column header="Still due" align="right" alignHeader="right" body={(p: LoanPeriod) => <span className={p.stillDue > 0 && p.isDue ? 'debt-up' : ''}>{formatPeso(p.stillDue)}</span>} />
                            <Column header="Withdrawn / added" align="right" alignHeader="right" body={(p: LoanPeriod) => <Adjusted withdrawn={p.withdrawn} deposited={p.deposited} />} />
                            <Column header="Advance balance" align="right" alignHeader="right" body={(p: LoanPeriod) => formatPeso(p.advanceBalance)} />
                            <Column
                                header="Status"
                                body={(p: LoanPeriod) => (
                                    <>
                                        <PeriodStatusTag status={p.status} />
                                        {p.advanceAdded > 0 && p.status !== 'Overpaid' && (
                                            <div className="text-xs text-color-secondary mt-1" style={{ whiteSpace: 'nowrap' }}>
                                                {formatPeso(p.advanceAdded)} extra, offset by withdrawal
                                            </div>
                                        )}
                                    </>
                                )}
                            />
                        </DataTable>
                        <p className="text-xs text-color-secondary mt-3 mb-0">
                            Difference = cash paid + advance used − required: positive is paid extra (it becomes advance), negative is still owed. Withdrawn / added is money taken out of or put back into the advance since the
                            previous due date. Advance balance is the unused advance as of each due date.
                            {loan.supportsAutoDeduction ? ' This loan type uses advance automatically on each due date.' : ' This loan type keeps advance until you choose Apply advance.'}
                        </p>
                    </TabPanel>
                    <TabPanel header={`Payments (${loan.payments.length})`} leftIcon="pi pi-wallet mr-2">
                        <DataTable value={loan.payments} dataKey="loanPaymentId" size="small" stripedRows scrollable paginator rows={12} emptyMessage="No payments recorded yet.">
                            <Column header="Payment date" body={(p: LoanPayment) => formatDate(p.paymentDate)} className="white-space-nowrap" />
                            <Column header="For month" body={(p: LoanPayment) => `Month ${p.periodNumber}`} />
                            <Column header="Amount" align="right" alignHeader="right" body={(p: LoanPayment) => <span className="font-semibold">{formatPeso(p.amount)}</span>} />
                            <Column header="Applied to month" align="right" alignHeader="right" body={(p: LoanPayment) => formatPeso(p.appliedAmount)} />
                            <Column
                                header="To advance"
                                align="right"
                                alignHeader="right"
                                body={(p: LoanPayment) =>
                                    p.advanceAmount ? <span className="debt-down">{formatPeso(p.advanceAmount)}</span> : '—'
                                }
                            />
                            <Column field="referenceNumber" header="Reference" />
                            <Column field="notes" header="Notes" style={{ maxWidth: '16rem' }} />
                            {loan.isActive && <Column header="Actions" alignHeader="right" body={paymentActions} style={{ width: '1%' }} className="white-space-nowrap" />}
                        </DataTable>
                        <p className="text-xs text-color-secondary mt-3 mb-0">
                            The amount paid is kept as entered. The part a month still needed is applied to it; the rest becomes advance. A payment cannot be lowered or deleted when its advance is already used or
                            withdrawn (the advance would go below zero).
                        </p>
                    </TabPanel>
                    <TabPanel header={`Advance usage (${activeDeductions})`} leftIcon="pi pi-forward mr-2">
                        <DataTable value={loan.advanceDeductions} dataKey="loanAdvanceDeductionId" size="small" stripedRows scrollable emptyMessage="No advance has been used yet." rowClassName={(d: LoanAdvanceDeduction) => (d.isReversed ? 'opacity-60' : '')}>
                            <Column header="Covered month" body={(d: LoanAdvanceDeduction) => `Month ${d.periodNumber}`} />
                            <Column header="Date" body={(d: LoanAdvanceDeduction) => formatDate(d.deductionDate)} className="white-space-nowrap" />
                            <Column header="Amount" align="right" alignHeader="right" body={(d: LoanAdvanceDeduction) => <span className={d.isReversed ? 'line-through' : 'font-semibold'}>{formatPeso(d.amount)}</span>} />
                            <Column
                                header="Status"
                                body={(d: LoanAdvanceDeduction) =>
                                    d.isReversed ? (
                                        <div className="flex flex-column gap-1">
                                            <Tag value="Reversed" icon="pi pi-undo" className="debt-tag-pending" rounded />
                                            {d.reversalReason && <span className="text-xs text-color-secondary">{d.reversalReason}</span>}
                                        </div>
                                    ) : (
                                        <Tag value="Applied" icon="pi pi-check" severity="success" rounded />
                                    )
                                }
                            />
                            <Column header="By" body={(d: LoanAdvanceDeduction) => (d.updatedBy === 'LoanAdvanceJob' ? 'Automatic' : d.updatedBy)} />
                            {loan.isActive && (
                                <Column
                                    header="Actions"
                                    alignHeader="right"
                                    style={{ width: '1%' }}
                                    className="white-space-nowrap"
                                    body={(d: LoanAdvanceDeduction) => (!d.isReversed ? <Button label="Reverse" icon="pi pi-undo" size="small" outlined severity="danger" onClick={() => setReversing(d)} /> : null)}
                                />
                            )}
                        </DataTable>
                        <p className="text-xs text-color-secondary mt-3 mb-0">
                            A short month is covered on its due date (or when advance next arrives), never with money a later withdrawal still needs. Reversed deductions stay here as history; their amount is back in
                            the advance balance.
                        </p>
                    </TabPanel>
                    <TabPanel header={`Withdrawals & deposits (${loan.advanceAdjustments.length})`} leftIcon="pi pi-arrow-right-arrow-left mr-2">
                        <div className="flex flex-wrap gap-4 mb-3 text-sm">
                            <span>
                                Withdrawn <b className="debt-up">{formatPeso(loan.totalWithdrawn)}</b>
                            </span>
                            <span>
                                Put back <b className="debt-down">{formatPeso(loan.totalDeposited)}</b>
                            </span>
                            <span>
                                Net <b>{formatSignedPeso(loan.totalDeposited - loan.totalWithdrawn)}</b>
                            </span>
                        </div>
                        <DataTable value={loan.advanceAdjustments} dataKey="loanAdvanceAdjustmentId" size="small" stripedRows scrollable paginator rows={12} emptyMessage="No withdrawals or deposits recorded.">
                            <Column header="Date" body={(a: LoanAdvanceAdjustment) => formatDate(a.adjustmentDate)} className="white-space-nowrap" />
                            <Column
                                header="Type"
                                body={(a: LoanAdvanceAdjustment) =>
                                    a.type === 'Withdrawal' ? <Tag value="Withdrawal" icon="pi pi-arrow-up-right" severity="danger" rounded /> : <Tag value="Deposit" icon="pi pi-arrow-down-left" severity="success" rounded />
                                }
                            />
                            <Column
                                header="Amount"
                                align="right"
                                alignHeader="right"
                                body={(a: LoanAdvanceAdjustment) => <span className={classNames('font-semibold white-space-nowrap', a.type === 'Withdrawal' ? 'debt-up' : 'debt-down')}>{`${a.type === 'Withdrawal' ? '−' : '+'}${formatPeso(a.amount)}`}</span>}
                            />
                            <Column field="notes" header="Notes" style={{ maxWidth: '20rem' }} />
                            {loan.isActive && (
                                <Column
                                    header="Actions"
                                    alignHeader="right"
                                    style={{ width: '1%' }}
                                    className="white-space-nowrap"
                                    body={(a: LoanAdvanceAdjustment) => (
                                        <div className="flex gap-1 justify-content-end">
                                            <Button icon="pi pi-pencil" rounded text aria-label="Edit" tooltip="Edit" tooltipOptions={{ position: 'top' }} onClick={() => setAdjustmentDialog({ adjustment: a })} />
                                            <Button icon="pi pi-trash" rounded text severity="danger" aria-label="Delete" tooltip="Delete" tooltipOptions={{ position: 'top' }} onClick={() => setDeleting({ kind: 'adjustment', adjustment: a })} />
                                        </div>
                                    )}
                                />
                            )}
                        </DataTable>
                        <p className="text-xs text-color-secondary mt-3 mb-0">
                            Money taken out of the advance (e.g. borrowed from the auto-debit balance) or put back (repayments, bank interest). A withdrawal cannot be more than the advance available on its date.
                        </p>
                    </TabPanel>
                </TabView>
            </div>

            <LoanDialog visible={editing} loan={loan} onHide={() => setEditing(false)} onSaved={load} />
            {paymentDialog && <LoanPaymentDialog visible loan={loan} payment={paymentDialog.payment} onHide={() => setPaymentDialog(null)} onSaved={load} />}
            {adjustmentDialog && <LoanAdjustmentDialog visible loan={loan} adjustment={adjustmentDialog.adjustment} onHide={() => setAdjustmentDialog(null)} onSaved={load} />}
            <ReverseDeductionDialog deduction={reversing} onHide={() => setReversing(null)} onSaved={load} />

            <ConfirmDialog
                visible={!!deleting}
                header={deleting?.kind === 'payment' ? 'Delete payment' : deleting?.kind === 'adjustment' ? `Delete ${deleting.adjustment.type.toLowerCase()}` : 'Archive loan'}
                confirmLabel={deleting?.kind === 'archive' ? 'Archive' : 'Delete'}
                message={
                    deleting?.kind === 'payment' ? (
                        <>
                            Delete the <b>{formatPeso(deleting.payment.amount)}</b> payment of {formatDate(deleting.payment.paymentDate)} for month {deleting.payment.periodNumber}? The loan is recalculated. This cannot be undone.
                        </>
                    ) : deleting?.kind === 'adjustment' ? (
                        <>
                            Delete the <b>{formatPeso(deleting.adjustment.amount)}</b> {deleting.adjustment.type.toLowerCase()} of {formatDate(deleting.adjustment.adjustmentDate)}? The advance is recalculated. This cannot be undone.
                        </>
                    ) : (
                        <>
                            Archive <b>{loan.name}</b>? It leaves the dashboard but keeps its history, and you can restore it from <i>Show archived</i>.
                        </>
                    )
                }
                loading={busy}
                onConfirm={confirmDelete}
                onHide={() => setDeleting(null)}
            />
        </>
    );
};

export default LoanPage;

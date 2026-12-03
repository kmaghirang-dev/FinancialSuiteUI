'use client';
import { ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import { Button } from 'primereact/button';
import { Column } from 'primereact/column';
import { DataTable, DataTableStateEvent } from 'primereact/datatable';
import { Dropdown } from 'primereact/dropdown';
import { TreeSelect } from 'primereact/treeselect';
import { InputText } from 'primereact/inputtext';
import { Tag } from 'primereact/tag';
import { useRouter } from 'next/navigation';
import ConfirmDialog from '@/app/components/ConfirmDialog';
import PageHeader from '@/app/components/PageHeader';
import PieChart from '@/app/components/PieChart';
import { formatDate, formatPeso, toApiDate } from '@/app/components/credit-card/format';
import { usePagedData } from '@/app/hooks/usePagedData';
import { LEDGER_PAGE_SIZES, LedgerOptions, LedgerReport, LedgerTransaction, SavedTransaction, ScheduledPayment, TYPE_LABEL, TransactionType, categoriesFor, ledgerService, savedTransactionService, scheduledPaymentService } from '@/app/services/ledger.service';
import { useToast } from '@/layout/context/toastcontext';
import BreakdownTable from './BreakdownTable';
import InstallmentMonthDialog, { InstallmentMonthRef } from './InstallmentMonthDialog';
import PendingSavedReminder from './PendingSavedReminder';
import TransactionDialog from './TransactionDialog';
import { categoryLabel, monthName, percentChange, toTreeNodes } from './ledgerFormat';

const CURRENT_YEAR = new Date().getFullYear();
const YEARS = Array.from({ length: 8 }, (_, i) => CURRENT_YEAR + 1 - i).map((y) => ({ label: String(y), value: y }));
const MONTHS = [{ label: 'All months', value: 0 }, ...Array.from({ length: 12 }, (_, i) => ({ label: monthName(i + 1, 'long'), value: i + 1 }))];

const range = (year: number, month: number) =>
    month ? { from: toApiDate(new Date(year, month - 1, 1)), to: toApiDate(new Date(year, month, 0)) } : { from: `${year}-01-01`, to: `${year}-12-31` };

const SummaryCard = ({ label, icon, value, hint, tone = 'neutral' }: { label: string; icon: string; value: ReactNode; hint?: ReactNode; tone?: 'down' | 'up' | 'neutral' }) => (
    <div className="col-12 md:col-4">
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

interface Props {
    type: TransactionType;
}

// Money In and Money Out share this page: Year/Month filters (current month by default) drive the total, the records,
// the pie chart by category and the breakdowns, so all of them always show the same period.
const LedgerTypePage = ({ type }: Props) => {
    const router = useRouter();
    const { showSuccess, showError } = useToast();
    const income = type === 'Income';
    const label = TYPE_LABEL[type];

    const [year, setYear] = useState(CURRENT_YEAR);
    const [month, setMonth] = useState(new Date().getMonth() + 1);
    const [categoryId, setCategoryId] = useState<string | null>(null);
    const [report, setReport] = useState<LedgerReport | null>(null);
    const [options, setOptions] = useState<LedgerOptions | null>(null);
    const [schedules, setSchedules] = useState<ScheduledPayment[]>([]);
    const [savedTransactions, setSavedTransactions] = useState<SavedTransaction[]>([]);
    const [dialog, setDialog] = useState<{ transaction: LedgerTransaction | null; prefill?: { saved: SavedTransaction; date: Date } } | null>(null);
    // Bumped after every change so the pending reminder is read again.
    const [changes, setChanges] = useState(0);
    const [editingMonth, setEditingMonth] = useState<InstallmentMonthRef | null>(null);
    const [deleting, setDeleting] = useState<LedgerTransaction | null>(null);
    const [deleteBusy, setDeleteBusy] = useState(false);

    useEffect(() => {
        Promise.all([ledgerService.getOptions(), scheduledPaymentService.getAll(), savedTransactionService.getAll(true)])
            .then(([o, s, t]) => {
                setOptions(o);
                setSchedules(s);
                setSavedTransactions(t);
            })
            .catch(showError);
    }, [showError]);

    const loadReport = useCallback(() => {
        ledgerService
            .getReport(year, month || null)
            .then(setReport)
            .catch(showError);
    }, [year, month, showError]);

    useEffect(loadReport, [loadReport]);

    const filters = useMemo(() => ({ ...range(year, month), transactionType: type, categoryId: categoryId ?? undefined }), [year, month, type, categoryId]);
    const data = usePagedData((query) => ledgerService.getPaginated(query, filters), { field: 'transactionDate', order: -1 }, JSON.stringify(filters), 30);

    const reload = () => {
        data.reload();
        loadReport();
        setChanges((n) => n + 1);
    };

    const confirmDelete = async () => {
        if (!deleting) return;
        setDeleteBusy(true);
        try {
            await ledgerService.delete(deleting.ledgerTransactionId);
            showSuccess(`${label} deleted.`);
            setDeleting(null);
            reload();
        } catch (error) {
            showError(error);
        } finally {
            setDeleteBusy(false);
        }
    };

    const periodLabel = month ? `${monthName(month, 'long')} ${year}` : `${year}`;
    const previousLabel = month ? `${monthName(month === 1 ? 12 : month - 1)} ${month === 1 ? year - 1 : year}` : `${year - 1}`;
    const total = (income ? report?.period.totalIncome : report?.period.totalExpenses) ?? 0;
    const previousTotal = (income ? report?.previousPeriod.totalIncome : report?.previousPeriod.totalExpenses) ?? 0;
    const recurring = (income ? report?.period.recurringIncome : report?.period.recurringExpenses) ?? 0;
    const byCategory = (income ? report?.incomeByCategory : report?.expensesByCategory) ?? [];
    const byDetail = (income ? report?.incomeByDetail : report?.expensesByDetail) ?? [];
    const byMethod = (income ? report?.incomeByPaymentMethod : report?.expensesByPaymentMethod) ?? [];
    const change = percentChange(total, previousTotal);
    const top = byCategory[0];

    const amountCell = (row: LedgerTransaction) => <span className={`font-semibold ${income ? 'debt-down' : ''}`}>{formatPeso(row.amount)}</span>;

    const descriptionCell = (row: LedgerTransaction) => (
        <div className="flex flex-column gap-1" style={{ minWidth: '12rem' }}>
            <span className="font-medium">{row.description}</span>
            {row.remarks && <span className="text-xs text-color-secondary">{row.remarks}</span>}
        </div>
    );

    const actionsCell = (row: LedgerTransaction) =>
        row.loanId ? (
            // Loan payments are recorded (and changed) in the Loan Tracker; this row follows them.
            <div className="flex gap-1 justify-content-end">
                <Button icon="pi pi-external-link" rounded text aria-label={`Open ${row.loanName} in the Loan Tracker`} tooltip="Open in Loan Tracker" tooltipOptions={{ position: 'top' }} onClick={() => router.push(`/loans/${row.loanId}`)} />
            </div>
        ) : row.ledgerInstallmentId ? (
            // One month of an installment: its amount is changed here (this month, it and later months, or all);
            // everything else from the installment.
            <div className="flex gap-1 justify-content-end">
                <Button
                    icon="pi pi-pencil"
                    rounded
                    text
                    aria-label={`Edit month ${row.installmentNumber} of ${row.description}`}
                    tooltip="Edit this month's amount"
                    tooltipOptions={{ position: 'top' }}
                    onClick={() =>
                        setEditingMonth({
                            ledgerInstallmentId: row.ledgerInstallmentId!,
                            name: row.description,
                            installmentNumber: row.installmentNumber!,
                            termMonths: row.installmentTermMonths!,
                            amount: row.amount,
                            remarks: row.remarks
                        })
                    }
                />
                <Button icon="pi pi-external-link" rounded text aria-label={`Open the ${row.description} installment`} tooltip="Open installment" tooltipOptions={{ position: 'top' }} onClick={() => router.push(`/ledger/installments?id=${row.ledgerInstallmentId}`)} />
            </div>
        ) : (
        <div className="flex gap-1 justify-content-end">
            <Button icon="pi pi-pencil" rounded text aria-label={`Edit ${row.description}`} disabled={!options} onClick={() => setDialog({ transaction: row })} />
            <Button icon="pi pi-trash" rounded text severity="danger" aria-label={`Delete ${row.description}`} onClick={() => setDeleting(row)} />
        </div>
        );

    return (
        <>
            <PageHeader
                title={label}
                description={income ? 'Money you received, by source and where it came in.' : 'Money you spent, by category and how you paid.'}
                icon={income ? 'pi pi-arrow-down-left' : 'pi pi-arrow-up-right'}
                actions={
                    <>
                        <Dropdown value={year} options={YEARS} onChange={(e) => setYear(e.value)} aria-label="Year" />
                        <Dropdown value={month} options={MONTHS} onChange={(e) => setMonth(e.value)} aria-label="Month" />
                        {month > 0 && (
                            <PendingSavedReminder year={year} month={month} type={type} refreshKey={changes} onAdd={(saved, date) => options && setDialog({ transaction: null, prefill: { saved, date } })} />
                        )}
                        <Button label={`Add ${label}`} icon="pi pi-plus" disabled={!options} onClick={() => setDialog({ transaction: null })} />
                    </>
                }
            />

            <div className="grid">
                <SummaryCard
                    label={`Total ${label}`}
                    icon={income ? 'pi pi-arrow-down-left' : 'pi pi-arrow-up-right'}
                    value={formatPeso(total)}
                    hint={change === null ? periodLabel : `${periodLabel} · ${Math.abs(change).toFixed(1)}% ${change >= 0 ? 'more' : 'less'} than ${previousLabel}`}
                    tone={total > 0 ? (income ? 'down' : 'up') : 'neutral'}
                />
                <SummaryCard label="From recurring" icon="pi pi-sync" value={formatPeso(recurring)} hint={`${formatPeso(total - recurring)} one-time`} />
                <SummaryCard label={income ? 'Largest source' : 'Largest category'} icon="pi pi-chart-pie" value={top ? top.name : '—'} hint={top ? `${formatPeso(top.amount)} · ${((top.amount / (total || 1)) * 100).toFixed(1)}% of ${periodLabel}` : `Nothing recorded for ${periodLabel}`} />
            </div>

            <div className="card mt-3">
                <div className="ledger-filter-bar mb-3">
                    <span className="p-input-icon-left">
                        <i className="pi pi-search" />
                        <InputText value={data.search} onChange={(e) => data.setSearch(e.target.value)} placeholder="Search description, remarks, reference" className="w-full" aria-label="Search" />
                    </span>
                    <TreeSelect
                        value={categoryId}
                        options={options ? toTreeNodes(categoriesFor(options, type), false) : []}
                        onChange={(e) => setCategoryId((e.value as string | null) ?? null)}
                        selectionMode="single"
                        placeholder="All categories"
                        showClear
                        filter
                        aria-label="Category"
                        className="ledger-category-filter"
                    />
                </div>

                {data.error && <div className="p-error mb-3">{data.error}</div>}

                <DataTable
                    value={data.items}
                    dataKey="ledgerTransactionId"
                    lazy
                    paginator
                    first={data.table.first}
                    rows={data.table.rows}
                    totalRecords={data.totalCount}
                    rowsPerPageOptions={LEDGER_PAGE_SIZES}
                    sortField={data.table.sortField}
                    sortOrder={data.table.sortOrder}
                    onPage={(e: DataTableStateEvent) => data.setTable((s) => ({ ...s, first: e.first, rows: e.rows }))}
                    onSort={(e: DataTableStateEvent) => data.setTable((s) => ({ ...s, first: 0, sortField: e.sortField, sortOrder: e.sortOrder }))}
                    loading={data.loading}
                    size="small"
                    stripedRows
                    scrollable
                    emptyMessage={`No ${label.toLowerCase()} for ${periodLabel}.`}
                >
                    <Column field="transactionDate" header="Date" sortable body={(row: LedgerTransaction) => formatDate(row.transactionDate)} className="white-space-nowrap" />
                    <Column field="description" header="Description" sortable body={descriptionCell} />
                    <Column header="Category" body={(row: LedgerTransaction) => categoryLabel(row.categoryName, row.categoryDetailName)} />
                    <Column field="paymentMethodName" header="Payment method" />
                    <Column
                        header=""
                        body={(row: LedgerTransaction) =>
                            row.source === 'Recurring' ? (
                                <Tag value="Recurring" className="ledger-tag-recurring" rounded />
                            ) : row.source === 'Loan' ? (
                                <Tag value="Loan" className="ledger-tag-loan" rounded />
                            ) : row.source === 'Installment' ? (
                                <Tag value={`Installment · ${row.installmentNumber} of ${row.installmentTermMonths}`} className="ledger-tag-installment" rounded />
                            ) : null
                        }
                    />
                    <Column field="amount" header="Amount" sortable align="right" alignHeader="right" className="white-space-nowrap" body={amountCell} />
                    <Column header="Actions" alignHeader="right" body={actionsCell} style={{ width: '1%' }} className="white-space-nowrap" />
                </DataTable>
                <p className="text-xs text-color-secondary mt-3 mb-0">
                    {data.totalCount} record{data.totalCount === 1 ? '' : 's'} · {periodLabel}
                </p>
            </div>

            <div className="grid mt-3">
                <div className="col-12 xl:col-6">
                    <div className="card h-full mb-0">
                        <PieChart
                            title={`${label} by category · ${periodLabel}`}
                            slices={byCategory.map((c) => ({ key: c.id, label: c.name, value: c.amount }))}
                            format={formatPeso}
                            centerLabel="Total"
                            emptyMessage={`No ${label.toLowerCase()} recorded for ${periodLabel}.`}
                        />
                    </div>
                </div>
                <div className="col-12 xl:col-6 flex flex-column gap-3">
                    <BreakdownTable title="By subcategory" rows={byDetail} emptyMessage="Nothing in this period." showCategory limit={6} barClassName={income ? 'ledger-share-income' : 'ledger-share-expense'} />
                    <BreakdownTable title={income ? 'Received through' : 'By payment method'} rows={byMethod} emptyMessage="Nothing in this period." barClassName={income ? 'ledger-share-income' : 'ledger-share-expense'} />
                </div>
            </div>

            {editingMonth && <InstallmentMonthDialog month={editingMonth} onHide={() => setEditingMonth(null)} onSaved={reload} />}
            {options && dialog && <TransactionDialog visible options={options} schedules={schedules} savedTransactions={savedTransactions} transaction={dialog.transaction} prefill={dialog.prefill} defaultType={type} onHide={() => setDialog(null)} onSaved={reload} />}

            <ConfirmDialog
                visible={!!deleting}
                header={`Delete ${label}`}
                message={
                    deleting && (
                        <>
                            Delete <b>{deleting.description}</b> ({formatPeso(deleting.amount)}, {formatDate(deleting.transactionDate)})?
                            {deleting.scheduledPeriodDate && ' It was added by a recurring payment and will not be added again.'}
                        </>
                    )
                }
                loading={deleteBusy}
                onConfirm={confirmDelete}
                onHide={() => setDeleting(null)}
            />
        </>
    );
};

export default LedgerTypePage;

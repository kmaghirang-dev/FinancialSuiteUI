'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Button } from 'primereact/button';
import { Column } from 'primereact/column';
import { DataTable, DataTableExpandedRows } from 'primereact/datatable';
import { ProgressBar } from 'primereact/progressbar';
import { SelectButton } from 'primereact/selectbutton';
import { Tag } from 'primereact/tag';
import ConfirmDialog from '@/app/components/ConfirmDialog';
import PageHeader from '@/app/components/PageHeader';
import { formatDate, formatPeso } from '@/app/components/credit-card/format';
import InstallmentDialog from '@/app/components/ledger/InstallmentDialog';
import InstallmentMonthDialog, { InstallmentMonthRef } from '@/app/components/ledger/InstallmentMonthDialog';
import { LedgerInstallment, LedgerInstallmentMonth, LedgerOptions, TYPE_LABEL, ledgerInstallmentService, ledgerService } from '@/app/services/ledger.service';
import { useToast } from '@/layout/context/toastcontext';

type StatusFilter = 'Active' | 'Completed' | 'All';

const STATUS_FILTERS: { label: string; value: StatusFilter }[] = [
    { label: 'Active', value: 'Active' },
    { label: 'Completed', value: 'Completed' },
    { label: 'All', value: 'All' }
];

// Amounts paid or received over a number of months. Each month is its own Money In / Money Out entry, created up
// front and kept in step with the installment: change the amount of one month (or it and every later month), add
// or remove months, or move the dates, all from here.
const InstallmentsPage = () => {
    const { showSuccess, showError } = useToast();
    const searchParams = useSearchParams();
    const focusId = searchParams.get('id');
    const [items, setItems] = useState<LedgerInstallment[]>([]);
    const [options, setOptions] = useState<LedgerOptions | null>(null);
    const [loading, setLoading] = useState(true);
    const [statusFilter, setStatusFilter] = useState<StatusFilter>('Active');
    const [expandedRows, setExpandedRows] = useState<DataTableExpandedRows>({});
    const [dialog, setDialog] = useState<{ installment: LedgerInstallment | null } | null>(null);
    const [editingMonth, setEditingMonth] = useState<InstallmentMonthRef | null>(null);
    const [deleting, setDeleting] = useState<LedgerInstallment | null>(null);
    const [busy, setBusy] = useState(false);

    const load = useCallback(() => {
        setLoading(true);
        ledgerInstallmentService
            .getAll()
            .then(setItems)
            .catch(showError)
            .finally(() => setLoading(false));
    }, [showError]);

    useEffect(load, [load]);
    useEffect(() => {
        ledgerService.getOptions().then(setOptions).catch(showError);
    }, [showError]);

    // Opened from a Money In / Money Out row: show that installment, expanded.
    useEffect(() => {
        if (!focusId) return;
        setStatusFilter('All');
        setExpandedRows((rows) => ({ ...rows, [focusId]: true }));
    }, [focusId]);

    const shown = useMemo(() => items.filter((x) => statusFilter === 'All' || x.status === statusFilter), [items, statusFilter]);

    const remove = async () => {
        if (!deleting) return;
        setBusy(true);
        try {
            await ledgerInstallmentService.delete(deleting.ledgerInstallmentId);
            showSuccess(`${deleting.name} and its ${deleting.termMonths} months deleted.`);
            setDeleting(null);
            load();
        } catch (error) {
            showError(error);
        } finally {
            setBusy(false);
        }
    };

    const nameCell = (row: LedgerInstallment) => (
        <div className="flex flex-column gap-1">
            <span className="font-semibold">{row.name}</span>
            <span className="text-xs text-color-secondary">
                {TYPE_LABEL[row.transactionType]} · {row.categoryPath} · {row.paymentMethodName}
            </span>
        </div>
    );

    const progressCell = (row: LedgerInstallment) => (
        <div className="flex flex-column gap-1" style={{ minWidth: '10rem' }}>
            <span className="text-sm">
                {row.pastCount} of {row.termMonths} months
            </span>
            <ProgressBar value={Math.round((row.pastCount / row.termMonths) * 100)} showValue={false} style={{ height: '0.4rem' }} />
        </div>
    );

    const amountCell = (row: LedgerInstallment) => (
        <div className="flex flex-column align-items-end gap-1">
            <span className="font-semibold">{formatPeso(row.totalAmount)}</span>
            <span className="text-xs text-color-secondary">{formatPeso(row.remainingAmount)} to go</span>
        </div>
    );

    const actionsCell = (row: LedgerInstallment) => (
        <div className="flex gap-1 justify-content-end">
            <Button icon="pi pi-pencil" rounded text aria-label={`Edit ${row.name}`} tooltip="Edit name, dates or months" tooltipOptions={{ position: 'top' }} disabled={!options} onClick={() => setDialog({ installment: row })} />
            <Button icon="pi pi-trash" rounded text severity="danger" aria-label={`Delete ${row.name}`} onClick={() => setDeleting(row)} />
        </div>
    );

    const monthsTable = (row: LedgerInstallment) => (
        <div className="p-2">
            <DataTable value={row.months} dataKey="ledgerTransactionId" size="small" className="installment-months">
                <Column header="Month" body={(m: LedgerInstallmentMonth) => `${m.installmentNumber} of ${row.termMonths}`} className="white-space-nowrap" />
                <Column header="Due" body={(m: LedgerInstallmentMonth) => formatDate(m.transactionDate)} className="white-space-nowrap" />
                <Column header="" body={(m: LedgerInstallmentMonth) => (m.isPast ? <Tag value="Past" className="ledger-tag-past" rounded /> : null)} />
                <Column header="Remarks" body={(m: LedgerInstallmentMonth) => <span className="text-sm text-color-secondary">{m.remarks}</span>} />
                <Column header="Amount" align="right" alignHeader="right" className="white-space-nowrap" body={(m: LedgerInstallmentMonth) => <span className={m.amount !== row.monthlyAmount ? 'font-semibold' : undefined}>{formatPeso(m.amount)}</span>} />
                <Column
                    header=""
                    alignHeader="right"
                    style={{ width: '1%' }}
                    body={(m: LedgerInstallmentMonth) => (
                        <Button
                            icon="pi pi-pencil"
                            rounded
                            text
                            size="small"
                            aria-label={`Edit month ${m.installmentNumber} of ${row.name}`}
                            onClick={() => setEditingMonth({ ledgerInstallmentId: row.ledgerInstallmentId, name: row.name, installmentNumber: m.installmentNumber, termMonths: row.termMonths, amount: m.amount, remarks: m.remarks })}
                        />
                    )}
                />
            </DataTable>
        </div>
    );

    return (
        <>
            <PageHeader
                title="Installments"
                description="Amounts paid over several months. Each month is its own Money In / Money Out entry, kept in step with the installment."
                icon="pi pi-calendar-plus"
                actions={<Button label="Add installment" icon="pi pi-plus" disabled={!options} onClick={() => setDialog({ installment: null })} />}
            />

            <div className="card">
                <div className="flex flex-wrap align-items-center justify-content-between gap-3 mb-3">
                    <SelectButton value={statusFilter} options={STATUS_FILTERS} onChange={(e) => setStatusFilter(e.value ?? 'Active')} aria-label="Status" />
                    <span className="text-sm text-color-secondary">Expand an installment to see and edit its months.</span>
                </div>

                <DataTable
                    value={shown}
                    dataKey="ledgerInstallmentId"
                    loading={loading}
                    size="small"
                    stripedRows
                    scrollable
                    expandedRows={expandedRows}
                    onRowToggle={(e) => setExpandedRows(e.data as DataTableExpandedRows)}
                    rowExpansionTemplate={monthsTable}
                    emptyMessage={statusFilter === 'Active' ? 'No active installments.' : 'No installments.'}
                >
                    <Column expander style={{ width: '3rem' }} />
                    <Column header="Installment" body={nameCell} />
                    <Column header="Monthly" align="right" alignHeader="right" className="white-space-nowrap" body={(row: LedgerInstallment) => formatPeso(row.monthlyAmount)} />
                    <Column header="Progress" body={progressCell} />
                    <Column header="Next due" className="white-space-nowrap" body={(row: LedgerInstallment) => (row.nextDueDate ? formatDate(row.nextDueDate) : <Tag value="Completed" severity="success" rounded />)} />
                    <Column header="Total" align="right" alignHeader="right" className="white-space-nowrap" body={amountCell} />
                    <Column header="Actions" alignHeader="right" body={actionsCell} style={{ width: '1%' }} className="white-space-nowrap" />
                </DataTable>
            </div>

            {options && dialog && <InstallmentDialog options={options} installment={dialog.installment} onHide={() => setDialog(null)} onSaved={load} />}
            {editingMonth && <InstallmentMonthDialog month={editingMonth} onHide={() => setEditingMonth(null)} onSaved={load} />}

            <ConfirmDialog
                visible={!!deleting}
                header="Delete installment"
                message={
                    deleting && (
                        <>
                            Delete <b>{deleting.name}</b> and all {deleting.termMonths} of its months, including the {deleting.pastCount} already past? This cannot be undone. To stop it early but keep the past months, edit it and lower
                            the number of months instead.
                        </>
                    )
                }
                loading={busy}
                onConfirm={remove}
                onHide={() => setDeleting(null)}
            />
        </>
    );
};

export default InstallmentsPage;

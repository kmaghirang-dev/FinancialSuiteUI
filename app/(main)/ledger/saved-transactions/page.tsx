'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Button } from 'primereact/button';
import { Column } from 'primereact/column';
import { DataTable } from 'primereact/datatable';
import { InputSwitch } from 'primereact/inputswitch';
import { SelectButton } from 'primereact/selectbutton';
import { Tag } from 'primereact/tag';
import ConfirmDialog from '@/app/components/ConfirmDialog';
import PageHeader from '@/app/components/PageHeader';
import { formatPeso } from '@/app/components/credit-card/format';
import SavedTransactionDialog from '@/app/components/ledger/SavedTransactionDialog';
import { ordinal } from '@/app/components/ledger/ledgerFormat';
import { LedgerOptions, SavedTransaction, TYPE_LABEL, TransactionType, ledgerService, savedTransactionService } from '@/app/services/ledger.service';
import { useToast } from '@/layout/context/toastcontext';

type TypeFilter = 'All' | TransactionType;

const TYPE_FILTERS: { label: string; value: TypeFilter }[] = [
    { label: 'All', value: 'All' },
    { label: 'Money Out', value: 'Expense' },
    { label: 'Money In', value: 'Income' }
];

// Reusable Money In / Money Out entries. Choosing one in the Add Money In / Money Out form fills in its details;
// it never adds a transaction by itself.
const SavedTransactionsPage = () => {
    const { showSuccess, showError } = useToast();
    const [items, setItems] = useState<SavedTransaction[]>([]);
    const [options, setOptions] = useState<LedgerOptions | null>(null);
    const [loading, setLoading] = useState(true);
    const [typeFilter, setTypeFilter] = useState<TypeFilter>('All');
    const [showInactive, setShowInactive] = useState(false);
    const [dialog, setDialog] = useState<{ saved: SavedTransaction | null } | null>(null);
    const [deleting, setDeleting] = useState<SavedTransaction | null>(null);
    const [busyId, setBusyId] = useState<string | null>(null);

    const load = useCallback(() => {
        setLoading(true);
        savedTransactionService
            .getAll()
            .then(setItems)
            .catch(showError)
            .finally(() => setLoading(false));
    }, [showError]);

    useEffect(load, [load]);
    useEffect(() => {
        ledgerService.getOptions().then(setOptions).catch(showError);
    }, [showError]);

    const shown = useMemo(() => items.filter((x) => (typeFilter === 'All' || x.transactionType === typeFilter) && (showInactive || x.isActive)), [items, typeFilter, showInactive]);

    const setActive = async (row: SavedTransaction, isActive: boolean) => {
        setBusyId(row.savedTransactionId);
        try {
            await savedTransactionService.setActive(row.savedTransactionId, isActive);
            showSuccess(isActive ? `${row.name} is active again.` : `${row.name} is hidden from the Money In / Money Out form.`);
            load();
        } catch (error) {
            showError(error);
        } finally {
            setBusyId(null);
        }
    };

    const remove = async () => {
        if (!deleting) return;
        setBusyId(deleting.savedTransactionId);
        try {
            await savedTransactionService.delete(deleting.savedTransactionId);
            showSuccess(`${deleting.name} deleted. Transactions made from it are not affected.`);
            setDeleting(null);
            load();
        } catch (error) {
            showError(error);
        } finally {
            setBusyId(null);
        }
    };

    const nameCell = (row: SavedTransaction) => (
        <div className="flex flex-column">
            <span className="font-semibold">{row.name}</span>
            {row.description && row.description !== row.name && <span className="text-xs text-color-secondary">{row.description}</span>}
        </div>
    );

    const categoryCell = (row: SavedTransaction) => (
        <span className="flex align-items-center gap-2">
            {row.categoryPath}
            {!row.categoryIsActive && <Tag value="Inactive category" severity="warning" rounded />}
        </span>
    );

    const actionsCell = (row: SavedTransaction) => (
        <div className="flex gap-1 justify-content-end align-items-center">
            <InputSwitch checked={row.isActive} disabled={busyId === row.savedTransactionId} onChange={(e) => setActive(row, !!e.value)} aria-label={`${row.name}: ${row.isActive ? 'active' : 'inactive'}`} tooltip={row.isActive ? 'Active' : 'Inactive'} />
            <Button icon="pi pi-pencil" rounded text aria-label={`Edit ${row.name}`} disabled={!options} onClick={() => setDialog({ saved: row })} />
            <Button icon="pi pi-trash" rounded text severity="danger" aria-label={`Delete ${row.name}`} onClick={() => setDeleting(row)} />
        </div>
    );

    return (
        <>
            <PageHeader
                title="Saved Transactions"
                description="Reusable Money In and Money Out entries. Pick one when adding a transaction to fill in its details."
                icon="pi pi-bookmark"
                actions={<Button label="Add saved transaction" icon="pi pi-plus" disabled={!options} onClick={() => setDialog({ saved: null })} />}
            />

            <div className="card">
                <div className="flex flex-wrap align-items-center justify-content-between gap-3 mb-3">
                    <SelectButton value={typeFilter} options={TYPE_FILTERS} onChange={(e) => setTypeFilter(e.value ?? 'All')} aria-label="Type" />
                    <label className="flex align-items-center gap-2 text-sm">
                        <InputSwitch checked={showInactive} onChange={(e) => setShowInactive(!!e.value)} aria-label="Show inactive" />
                        Show inactive
                    </label>
                </div>

                <DataTable value={shown} dataKey="savedTransactionId" loading={loading} size="small" stripedRows scrollable emptyMessage="No saved transactions yet.">
                    <Column header="Name" body={nameCell} />
                    <Column header="Type" body={(row: SavedTransaction) => <Tag value={TYPE_LABEL[row.transactionType]} className={row.transactionType === 'Income' ? 'ledger-tag-income' : 'ledger-tag-expense'} rounded />} />
                    <Column header="Category" body={categoryCell} />
                    <Column header="Payment method" body={(row: SavedTransaction) => row.paymentMethodName || <span className="text-color-secondary">Any</span>} />
                    <Column header="Due" className="white-space-nowrap" body={(row: SavedTransaction) => (row.dueDay ? `Every ${ordinal(row.dueDay)}` : <span className="text-color-secondary">—</span>)} />
                    <Column
                        header="Amount"
                        align="right"
                        alignHeader="right"
                        className="white-space-nowrap"
                        body={(row: SavedTransaction) => (row.amount != null ? <span className="font-semibold">{formatPeso(row.amount)}</span> : <span className="text-color-secondary">Varies</span>)}
                    />
                    <Column header="Actions" alignHeader="right" body={actionsCell} style={{ width: '1%' }} className="white-space-nowrap" />
                </DataTable>
            </div>

            {options && dialog && (
                <SavedTransactionDialog visible options={options} saved={dialog.saved} defaultType={typeFilter === 'Income' ? 'Income' : 'Expense'} onHide={() => setDialog(null)} onSaved={load} />
            )}

            <ConfirmDialog
                visible={!!deleting}
                header="Delete saved transaction"
                message={deleting && <>Delete <b>{deleting.name}</b>? Transactions already made from it are not changed.</>}
                loading={!!deleting && busyId === deleting.savedTransactionId}
                onConfirm={remove}
                onHide={() => setDeleting(null)}
            />
        </>
    );
};

export default SavedTransactionsPage;

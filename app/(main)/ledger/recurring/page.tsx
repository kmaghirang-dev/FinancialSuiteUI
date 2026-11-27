'use client';
import { ReactNode, useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from 'primereact/button';
import { Column } from 'primereact/column';
import { DataTable } from 'primereact/datatable';
import { InputSwitch } from 'primereact/inputswitch';
import { Tag } from 'primereact/tag';
import ConfirmDialog from '@/app/components/ConfirmDialog';
import PageHeader from '@/app/components/PageHeader';
import { formatDate, formatPeso } from '@/app/components/credit-card/format';
import ScheduledPaymentDialog from '@/app/components/ledger/ScheduledPaymentDialog';
import { categoryLabel, frequencyLabel } from '@/app/components/ledger/ledgerFormat';
import { LedgerOptions, ScheduleStatus, ScheduledPayment, ScheduledPaymentOverview, TYPE_LABEL, UpcomingScheduledPayment, ledgerService, scheduledPaymentService } from '@/app/services/ledger.service';
import { useToast } from '@/layout/context/toastcontext';

const UPCOMING_DAYS = 30;

const SummaryCard = ({ label, icon, value, hint }: { label: string; icon: string; value: ReactNode; hint?: ReactNode }) => (
    <div className="col-12 sm:col-6 xl:col-3">
        <div className="card h-full mb-0 debt-summary-card tone-neutral">
            <div className="debt-summary-label">
                <i className={icon} aria-hidden />
                {label}
            </div>
            <div className="debt-summary-value">{value}</div>
            {hint && <div className="debt-summary-hint">{hint}</div>}
        </div>
    </div>
);

const STATUS: Record<ScheduleStatus, { label: string; severity: 'success' | 'info' | 'warning' | null }> = {
    Active: { label: 'On', severity: 'success' },
    Disabled: { label: 'Off', severity: 'warning' },
    Ended: { label: 'Ended', severity: 'info' },
    Archived: { label: 'Archived', severity: null }
};

const TypeTag = ({ type }: { type: ScheduledPayment['transactionType'] }) => <Tag value={TYPE_LABEL[type]} className={type === 'Income' ? 'ledger-tag-income' : 'ledger-tag-expense'} rounded />;

// Recurring Money In and Money Out. Each adds a transaction on its billing date while it is ON; nothing here counts as
// money until that transaction exists. Turning one OFF keeps everything already added.
const RecurringPage = () => {
    const router = useRouter();
    const { showSuccess, showError } = useToast();
    const [overview, setOverview] = useState<ScheduledPaymentOverview | null>(null);
    const [options, setOptions] = useState<LedgerOptions | null>(null);
    const [loading, setLoading] = useState(true);
    const [dialog, setDialog] = useState<{ schedule: ScheduledPayment | null } | null>(null);
    const [archiving, setArchiving] = useState<ScheduledPayment | null>(null);
    const [busyId, setBusyId] = useState<string | null>(null);

    const load = useCallback(() => {
        setLoading(true);
        scheduledPaymentService
            .getOverview(UPCOMING_DAYS)
            .then(setOverview)
            .catch(showError)
            .finally(() => setLoading(false));
    }, [showError]);

    useEffect(load, [load]);
    useEffect(() => {
        ledgerService.getOptions().then(setOptions).catch(showError);
    }, [showError]);

    const setEnabled = async (schedule: ScheduledPayment, isEnabled: boolean) => {
        setBusyId(schedule.scheduledPaymentId);
        try {
            await scheduledPaymentService.setEnabled(schedule.scheduledPaymentId, isEnabled);
            showSuccess(isEnabled ? `${schedule.name} is ON. It resumes at its next billing date.` : `${schedule.name} is OFF. Transactions already added are kept.`);
            load();
        } catch (error) {
            showError(error);
        } finally {
            setBusyId(null);
        }
    };

    const archive = async () => {
        if (!archiving) return;
        setBusyId(archiving.scheduledPaymentId);
        try {
            await scheduledPaymentService.archive(archiving.scheduledPaymentId);
            showSuccess(`${archiving.name} archived. Its transactions are kept.`);
            setArchiving(null);
            load();
        } catch (error) {
            showError(error);
        } finally {
            setBusyId(null);
        }
    };

    const nameCell = (row: ScheduledPayment) => (
        <div className="flex flex-column gap-1" style={{ minWidth: '10rem' }}>
            <span className="font-semibold">{row.name}</span>
            <span className="text-xs text-color-secondary">
                {categoryLabel(row.categoryName, row.categoryDetailName)} · {row.paymentMethodName}
            </span>
        </div>
    );

    const nextCell = (row: ScheduledPayment) => {
        if (row.status === 'Ended') return <span className="text-color-secondary">Ended {formatDate(row.endDate)}</span>;
        if (!row.isEnabled) return <span className="text-color-secondary">Off</span>;
        return (
            <div className="flex flex-column">
                <span>{formatDate(row.nextGenerationDate)}</span>
                {row.endDate && <span className="text-xs text-color-secondary">until {formatDate(row.endDate)}</span>}
            </div>
        );
    };

    const switchCell = (row: ScheduledPayment) => (
        <InputSwitch
            checked={row.isEnabled}
            disabled={busyId === row.scheduledPaymentId || row.status === 'Ended'}
            onChange={(e) => setEnabled(row, !!e.value)}
            aria-label={`${row.name}: recurring ${row.isEnabled ? 'on' : 'off'}`}
        />
    );

    const actionsCell = (row: ScheduledPayment) => (
        <div className="flex gap-1 justify-content-end">
            <Button
                icon="pi pi-list"
                rounded
                text
                aria-label={`Open ${TYPE_LABEL[row.transactionType]}`}
                tooltip={`Open ${TYPE_LABEL[row.transactionType]}`}
                tooltipOptions={{ position: 'top' }}
                onClick={() => router.push(row.transactionType === 'Income' ? '/ledger/money-in' : '/ledger/money-out')}
            />
            <Button icon="pi pi-pencil" rounded text aria-label={`Edit ${row.name}`} disabled={!options} onClick={() => setDialog({ schedule: row })} />
            <Button icon="pi pi-inbox" rounded text severity="danger" aria-label={`Archive ${row.name}`} tooltip="Archive" tooltipOptions={{ position: 'top' }} onClick={() => setArchiving(row)} />
        </div>
    );

    const upcomingTotal = (type: string) => (overview?.upcoming ?? []).filter((u) => u.transactionType === type).reduce((sum, u) => sum + u.amount, 0);

    return (
        <>
            <PageHeader
                title="Recurring"
                description="Transactions that repeat. While ON, each one is added to Money In or Money Out on its billing date, once per date."
                icon="pi pi-sync"
                actions={<Button label="Add recurring" icon="pi pi-plus" disabled={!options} onClick={() => setDialog({ schedule: null })} />}
            />

            <div className="grid">
                <SummaryCard label="Recurring Money Out" icon="pi pi-arrow-up-right" value={formatPeso(overview?.monthlyMoneyOut ?? 0)} hint={`per month · ${formatPeso((overview?.monthlyMoneyOut ?? 0) * 12)} a year`} />
                <SummaryCard label="Recurring Money In" icon="pi pi-arrow-down-left" value={formatPeso(overview?.monthlyMoneyIn ?? 0)} hint={`per month · ${formatPeso((overview?.monthlyMoneyIn ?? 0) * 12)} a year`} />
                <SummaryCard label="Recurring on" icon="pi pi-power-off" value={`${overview?.activeCount ?? 0}`} hint={`${overview?.disabledCount ?? 0} turned off`} />
                <SummaryCard label={`Next ${UPCOMING_DAYS} days`} icon="pi pi-clock" value={formatPeso(upcomingTotal('Expense'))} hint={`going out · ${formatPeso(upcomingTotal('Income'))} coming in`} />
            </div>

            <div className="card mt-3">
                <DataTable value={overview?.items ?? []} dataKey="scheduledPaymentId" loading={loading} size="small" stripedRows scrollable emptyMessage="No recurring transactions yet.">
                    <Column header="Name" body={nameCell} />
                    <Column header="Type" body={(row: ScheduledPayment) => <TypeTag type={row.transactionType} />} />
                    <Column header="Amount" align="right" alignHeader="right" className="white-space-nowrap" body={(row: ScheduledPayment) => <span className="font-semibold">{formatPeso(row.amount)}</span>} />
                    <Column header="Frequency" body={(row: ScheduledPayment) => frequencyLabel(row)} />
                    <Column header="Next transaction" className="white-space-nowrap" body={nextCell} />
                    <Column header="Status" body={(row: ScheduledPayment) => <Tag value={STATUS[row.status].label} severity={STATUS[row.status].severity} className={STATUS[row.status].severity ? undefined : 'debt-tag-pending'} rounded />} />
                    <Column header="Recurring" body={switchCell} />
                    <Column header="Actions" alignHeader="right" body={actionsCell} style={{ width: '1%' }} className="white-space-nowrap" />
                </DataTable>
            </div>

            <div className="card mt-3">
                <h5 className="mt-0 mb-1">Coming up in the next {UPCOMING_DAYS} days</h5>
                <p className="m-0 mb-3 text-sm text-color-secondary">Added automatically on each date. Not counted in any total until then.</p>
                <DataTable value={overview?.upcoming ?? []} loading={loading} size="small" stripedRows scrollable emptyMessage="Nothing coming up in this window.">
                    <Column header="Date" className="white-space-nowrap" body={(row: UpcomingScheduledPayment) => formatDate(row.date)} />
                    <Column field="name" header="Name" />
                    <Column header="Type" body={(row: UpcomingScheduledPayment) => <TypeTag type={row.transactionType} />} />
                    <Column field="paymentMethodName" header="Payment method" />
                    <Column header="Amount" align="right" alignHeader="right" className="white-space-nowrap" body={(row: UpcomingScheduledPayment) => formatPeso(row.amount)} />
                </DataTable>
            </div>

            {options && dialog && <ScheduledPaymentDialog visible options={options} schedule={dialog.schedule} onHide={() => setDialog(null)} onSaved={load} />}

            <ConfirmDialog
                visible={!!archiving}
                header="Archive"
                confirmLabel="Archive"
                message={archiving && <>Archive <b>{archiving.name}</b>? It stops adding transactions; everything already added is kept.</>}
                loading={!!archiving && busyId === archiving.scheduledPaymentId}
                onConfirm={archive}
                onHide={() => setArchiving(null)}
            />
        </>
    );
};

export default RecurringPage;

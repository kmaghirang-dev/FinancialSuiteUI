'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Button } from 'primereact/button';
import { OverlayPanel } from 'primereact/overlaypanel';
import { Tag } from 'primereact/tag';
import { formatDate, formatPeso, parseApiDate } from '@/app/components/credit-card/format';
import { PendingSavedTransaction, SavedTransaction, TransactionType, savedTransactionService } from '@/app/services/ledger.service';
import { useToast } from '@/layout/context/toastcontext';
import { monthName } from './ledgerFormat';

interface Props {
    year: number;
    month: number;
    type: TransactionType;
    // Changes whenever transactions were added or removed, so the list is read again.
    refreshKey: number;
    onAdd: (saved: SavedTransaction, date: Date) => void;
}

// A bell beside the month filter: saved transactions with a due day that have no row yet in the selected month.
const PendingSavedReminder = ({ year, month, type, refreshKey, onAdd }: Props) => {
    const { showError } = useToast();
    const panel = useRef<OverlayPanel>(null);
    const [items, setItems] = useState<PendingSavedTransaction[] | null>(null);

    useEffect(() => {
        let current = true;
        savedTransactionService
            .getPending(year, month, type)
            .then((x) => current && setItems(x))
            .catch((error) => current && showError(error));
        return () => {
            current = false;
        };
    }, [year, month, type, refreshKey, showError]);

    const count = items?.length ?? 0;
    const overdue = items?.filter((x) => x.isOverdue).length ?? 0;
    const period = `${monthName(month, 'long')} ${year}`;

    return (
        <>
            <Button
                icon="pi pi-bell"
                outlined
                severity={overdue ? 'danger' : 'secondary'}
                badge={count ? String(count) : undefined}
                badgeClassName={overdue ? 'p-badge-danger' : 'p-badge-warning'}
                aria-label={count ? `${count} saved transaction${count === 1 ? '' : 's'} not recorded for ${period}` : `Nothing pending for ${period}`}
                aria-haspopup
                tooltip={count ? 'Not recorded yet' : 'Nothing pending'}
                tooltipOptions={{ position: 'top' }}
                onClick={(e) => panel.current?.toggle(e)}
            />
            <OverlayPanel ref={panel} className="pending-saved-panel" aria-label={`Pending for ${period}`}>
                <div className="flex align-items-center justify-content-between gap-3 mb-2">
                    <span className="font-semibold">Not recorded · {period}</span>
                    {overdue > 0 && <Tag value={`${overdue} overdue`} severity="danger" rounded />}
                </div>
                {items === null ? (
                    <p className="m-0 text-color-secondary text-sm">Loading…</p>
                ) : count === 0 ? (
                    <p className="m-0 text-color-secondary text-sm">Every saved transaction with a due day is recorded for {period}.</p>
                ) : (
                    <ul className="pending-saved-list">
                        {items.map(({ savedTransaction: s, dueDate, isOverdue }) => (
                            <li key={s.savedTransactionId}>
                                <div className="flex flex-column gap-1 min-w-0">
                                    <span className="font-medium white-space-nowrap overflow-hidden text-overflow-ellipsis">{s.name}</span>
                                    <span className={`text-xs ${isOverdue ? 'pending-saved-overdue' : 'text-color-secondary'}`}>
                                        {isOverdue ? 'Overdue · ' : 'Due '}
                                        {formatDate(dueDate)}
                                    </span>
                                </div>
                                <span className="font-semibold white-space-nowrap ml-auto">{s.amount != null ? formatPeso(s.amount) : <span className="text-color-secondary font-normal">Varies</span>}</span>
                                <Button
                                    icon="pi pi-plus"
                                    rounded
                                    text
                                    aria-label={`Add ${s.name} for ${period}`}
                                    tooltip="Add to this month"
                                    tooltipOptions={{ position: 'left' }}
                                    onClick={() => {
                                        panel.current?.hide();
                                        onAdd(s, parseApiDate(dueDate));
                                    }}
                                />
                            </li>
                        ))}
                    </ul>
                )}
                <Link href="/ledger/saved-transactions" className="block text-sm mt-3" onClick={() => panel.current?.hide()}>
                    Manage saved transactions and due days
                </Link>
            </OverlayPanel>
        </>
    );
};

export default PendingSavedReminder;

import { formatPeso } from '@/app/components/credit-card/format';
import { LedgerBreakdown } from '@/app/services/ledger.service';

interface Props {
    title: string;
    rows: LedgerBreakdown[];
    emptyMessage: string;
    // Shows each row's category under its name (for the detail breakdown).
    showCategory?: boolean;
    // Only the largest rows; the rest are summed into "Everything else".
    limit?: number;
    barClassName?: string;
}

// Amount per group with its share of the total, largest first.
const BreakdownTable = ({ title, rows, emptyMessage, showCategory, limit, barClassName = 'ledger-share-expense' }: Props) => {
    const total = rows.reduce((sum, row) => sum + row.amount, 0);
    const shown = limit && rows.length > limit ? rows.slice(0, limit) : rows;
    const rest = rows.slice(shown.length);
    const restAmount = rest.reduce((sum, row) => sum + row.amount, 0);

    return (
        <div className="card h-full mb-0">
            <div className="flex align-items-baseline justify-content-between gap-2 mb-3">
                <h5 className="m-0">{title}</h5>
                {rows.length > 0 && <span className="font-semibold">{formatPeso(total)}</span>}
            </div>
            {rows.length === 0 && <div className="text-color-secondary text-sm">{emptyMessage}</div>}
            <ul className="ledger-breakdown">
                {shown.map((row) => {
                    const share = total > 0 ? (row.amount / total) * 100 : 0;
                    return (
                        <li key={row.id}>
                            <div className="flex justify-content-between align-items-baseline gap-3">
                                <span className="ledger-breakdown-name">{row.name}</span>
                                <span className="font-medium white-space-nowrap">{formatPeso(row.amount)}</span>
                            </div>
                            <div className="ledger-share-track" aria-hidden>
                                <div className={`ledger-share-bar ${barClassName}`} style={{ width: `${Math.max(share, 0.5)}%` }} />
                            </div>
                            <div className="flex justify-content-between gap-3 text-xs text-color-secondary">
                                <span>
                                    {showCategory && row.categoryName ? `${row.categoryName} · ` : ''}
                                    {row.count} transaction{row.count === 1 ? '' : 's'}
                                </span>
                                <span className="white-space-nowrap">{share.toFixed(1)}%</span>
                            </div>
                        </li>
                    );
                })}
                {rest.length > 0 && (
                    <li className="text-sm text-color-secondary">
                        Everything else ({rest.length}): {formatPeso(restAmount)}
                    </li>
                )}
            </ul>
        </div>
    );
};

export default BreakdownTable;

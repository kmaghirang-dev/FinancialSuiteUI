'use client';
import { ReactNode } from 'react';
import { Column } from 'primereact/column';
import { DataTable } from 'primereact/datatable';
import { Tag } from 'primereact/tag';
import { CreditCardLedger, DebtStatus } from '@/app/services/credit-card.service';
import DebtStatusTag from './DebtStatusTag';
import { formatDate, formatPeriod, formatPeso, formatSignedPeso, movementClass } from './format';

export interface HistoryRow {
    key: string;
    kind: 'baseline' | 'completed' | 'open';
    cardName: string;
    // "yyyy-MM-dd" for ordering rows across cards: the initial balance date, the cutoff, or the open period's start.
    sortDate: string;
    statementId?: string;
    period: ReactNode;
    statementDate?: string;
    openingBalance: number | null;
    totalPayments: number | null;
    paymentCount: number;
    estimatedNetActivity: number | null;
    // Entered on the SOA breakdown, when there is one.
    purchases?: number | null;
    reconciliationDifference?: number | null;
    installmentConversions?: number;
    installmentPrincipalBilled?: number;
    closingBalance: number | null;
    // Bank SOA difference.
    netDebtMovement: number | null;
    // Change in total debt; debtStatus follows it.
    adjustedDebtMovement: number | null;
    debtStatus?: DebtStatus;
    isLatest?: boolean;
    currentOutstanding?: number;
    // Unbilled installment principal at the row's date.
    installmentBalance?: number;
    // Payments that settle this SOA (or the initial balance), wherever they were posted. Display only.
    paidToward?: number;
    // Part of the bill converted to installments instead of paid.
    convertedFrom?: number;
    amountLeftToPay?: number;
    notes?: string;
}

// Rows in date order: the initial balance (baseline), each completed statement period, then the open period.
// includeBaseline is off when the rows are limited to a date range.
export const historyRows = (ledger: CreditCardLedger, includeBaseline = true): HistoryRow[] => {
    const rows: HistoryRow[] = [];
    if (includeBaseline) {
        rows.push({
            key: `${ledger.creditCardId}-baseline`,
            kind: 'baseline',
            cardName: ledger.displayName,
            sortDate: ledger.initialBalanceDate,
            period: (
                <div>
                    <div className="font-medium">Initial balance</div>
                    <div className="text-xs text-color-secondary">As of {formatDate(ledger.initialBalanceDate)}</div>
                </div>
            ),
            openingBalance: null,
            totalPayments: null,
            paymentCount: 0,
            estimatedNetActivity: null,
            closingBalance: ledger.initialBalance,
            netDebtMovement: null,
            adjustedDebtMovement: null,
            installmentBalance: ledger.initialTotalDebt - ledger.initialBalance,
            paidToward: ledger.paidTowardInitialBalance,
            convertedFrom: ledger.convertedFromInitialBalance,
            amountLeftToPay: Math.max(ledger.initialBalance - ledger.paidTowardInitialBalance - ledger.convertedFromInitialBalance, 0)
        });
    }
    ledger.periods.forEach((p) =>
        rows.push({
            key: p.statementId,
            kind: 'completed',
            cardName: ledger.displayName,
            sortDate: p.periodEndDate,
            statementId: p.statementId,
            period: (
                <div>
                    <div className="font-medium">{formatPeriod(p.periodStartDate, p.periodEndDate)}</div>
                    {p.isLatest && <Tag value="Latest SOA · current baseline" className="debt-tag-baseline mt-1" />}
                </div>
            ),
            statementDate: p.statementDate,
            openingBalance: p.openingBalance,
            totalPayments: p.totalPayments,
            paymentCount: p.paymentCount,
            estimatedNetActivity: p.estimatedNetActivity,
            purchases: p.purchases,
            reconciliationDifference: p.reconciliationDifference,
            installmentConversions: p.installmentConversions,
            installmentPrincipalBilled: p.installmentPrincipalBilled,
            closingBalance: p.closingBalance,
            netDebtMovement: p.netDebtMovement,
            adjustedDebtMovement: p.adjustedDebtMovement,
            debtStatus: p.debtStatus,
            isLatest: p.isLatest,
            installmentBalance: p.installmentBalance,
            paidToward: p.paidTowardStatement,
            convertedFrom: p.convertedFromStatement,
            amountLeftToPay: p.amountLeftToPay,
            notes: p.notes
        })
    );
    if (ledger.openPeriod) {
        const open = ledger.openPeriod;
        rows.push({
            key: `${ledger.creditCardId}-open`,
            kind: 'open',
            cardName: ledger.displayName,
            sortDate: open.sinceDate,
            period: (
                <div>
                    <div className="font-medium">Current period</div>
                    <div className="text-xs text-color-secondary">After {formatDate(open.sinceDate)}, until the next SOA</div>
                </div>
            ),
            openingBalance: open.openingBalance,
            totalPayments: open.paymentsSoFar,
            paymentCount: open.paymentCount,
            estimatedNetActivity: null,
            installmentConversions: open.installmentConversionsSoFar,
            closingBalance: null,
            netDebtMovement: null,
            adjustedDebtMovement: null,
            currentOutstanding: open.currentOutstanding,
            installmentBalance: open.installmentBalance
        });
    }
    return rows;
};

const money = (value: number | null | undefined) => (value === null || value === undefined ? <span className="text-color-secondary">—</span> : formatPeso(value));
const signed = (value: number | null) => (value === null ? money(null) : <span className={`font-semibold white-space-nowrap ${movementClass(value)}`}>{formatSignedPeso(value)}</span>);

const installmentsCell = (row: HistoryRow) => {
    const converted = row.installmentConversions ?? 0;
    const billed = row.installmentPrincipalBilled ?? 0;
    const balance = row.installmentBalance ?? 0;
    if (converted === 0 && billed === 0 && balance === 0) return money(null);
    return (
        <div>
            {converted > 0 && <div>{formatPeso(converted)} converted</div>}
            {billed > 0 && <div className="text-xs text-color-secondary">{formatPeso(billed)} billed to SOA</div>}
            <div className="text-xs text-color-secondary">{formatPeso(balance)} still unbilled</div>
        </div>
    );
};

// How much of an SOA (or the initial balance) was settled: paid, converted to installments, and what is left.
const BillStatus = ({ row }: { row: HistoryRow }) => {
    const paid = row.paidToward ?? 0;
    const converted = row.convertedFrom ?? 0;
    const left = row.amountLeftToPay ?? 0;
    const parts = [paid > 0 ? `${formatPeso(paid)} paid` : null, converted > 0 ? `${formatPeso(converted)} to installments` : null].filter(Boolean).join(' + ');
    if (left === 0)
        return (
            <div className="text-xs debt-down">
                <i className="pi pi-check text-xs mr-1" aria-hidden />
                {converted > 0 ? 'Settled' : 'Paid in full'}
                {converted > 0 && <div className="text-color-secondary">{parts}</div>}
            </div>
        );
    return <div className="text-xs text-color-secondary">{parts ? `${parts} · ${formatPeso(left)} left` : 'Not paid yet'}</div>;
};

interface Props {
    rows: HistoryRow[];
    showCard?: boolean;
    // Edit/delete controls for completed statements.
    actions?: (row: HistoryRow) => ReactNode;
    emptyMessage?: string;
    footer?: ReactNode;
}

// Bank SOA columns (opening, closing, SOA difference) sit beside the actual-debt columns (charges, payments,
// installments, actual movement), so an installment conversion can't pass for a debt reduction.
const StatementHistoryTable = ({ rows, showCard, actions, emptyMessage = 'No statements yet.', footer }: Props) => (
    <DataTable
        value={rows}
        dataKey="key"
        size="small"
        stripedRows
        emptyMessage={emptyMessage}
        rowClassName={(row: HistoryRow) => ({ 'statement-row-baseline': row.kind === 'baseline', 'statement-row-open': row.kind === 'open' })}
        footerColumnGroup={footer as any}
        scrollable
    >
        {showCard && <Column field="cardName" header="Card" style={{ minWidth: '8rem' }} />}
        <Column header="Statement period" body={(row: HistoryRow) => row.period} style={{ minWidth: '12rem' }} />
        <Column header="Opening SOA" align="right" alignHeader="right" body={(row: HistoryRow) => money(row.openingBalance)} />
        <Column
            header="Payments"
            align="right"
            alignHeader="right"
            body={(row: HistoryRow) =>
                row.totalPayments === null ? (
                    money(null)
                ) : (
                    <div>
                        <div className="debt-down">{formatPeso(row.totalPayments)}</div>
                        <div className="text-xs text-color-secondary">
                            {row.paymentCount} payment{row.paymentCount === 1 ? '' : 's'}
                            {row.kind === 'open' ? ' so far' : ''}
                        </div>
                    </div>
                )
            }
        />
        <Column
            header="New charges (net)"
            align="right"
            alignHeader="right"
            body={(row: HistoryRow) =>
                row.kind === 'open' ? (
                    <span className="text-color-secondary">Pending next statement</span>
                ) : row.estimatedNetActivity === null ? (
                    money(null)
                ) : (
                    <div>
                        <div>{formatPeso(row.estimatedNetActivity)}</div>
                        {row.purchases !== null && row.purchases !== undefined && <div className="text-xs text-color-secondary">{formatPeso(row.purchases)} purchases</div>}
                        {!!row.reconciliationDifference && (
                            <div className="text-xs debt-up">
                                <i className="pi pi-exclamation-triangle text-xs mr-1" aria-hidden />
                                Breakdown off by {formatPeso(Math.abs(row.reconciliationDifference))}
                            </div>
                        )}
                    </div>
                )
            }
        />
        <Column header="Installments" align="right" alignHeader="right" body={installmentsCell} />
        <Column
            header="Closing SOA"
            align="right"
            alignHeader="right"
            body={(row: HistoryRow) =>
                row.kind === 'open' ? (
                    <div>
                        <div className="text-color-secondary">Awaiting SOA</div>
                        <div className="text-xs text-color-secondary">≈ {formatPeso(row.currentOutstanding!)} owed now</div>
                    </div>
                ) : (
                    <div>
                        <span className="font-semibold">{formatPeso(row.closingBalance)}</span>
                        {row.paidToward !== undefined && (row.closingBalance ?? 0) > 0 && <BillStatus row={row} />}
                    </div>
                )
            }
        />
        <Column header="SOA difference" align="right" alignHeader="right" body={(row: HistoryRow) => (row.netDebtMovement === null ? money(null) : <span className={`white-space-nowrap ${movementClass(row.netDebtMovement)}`}>{formatSignedPeso(row.netDebtMovement)}</span>)} />
        <Column header="Actual debt movement" align="right" alignHeader="right" body={(row: HistoryRow) => signed(row.adjustedDebtMovement)} />
        <Column header="Debt status" body={(row: HistoryRow) => <DebtStatusTag status={row.kind === 'baseline' ? 'Baseline' : row.kind === 'open' ? 'Pending' : row.debtStatus!} />} />
        {actions && <Column body={(row: HistoryRow) => (row.kind === 'completed' ? actions(row) : null)} style={{ width: '1%' }} className="white-space-nowrap" />}
    </DataTable>
);

export default StatementHistoryTable;

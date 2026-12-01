import { AuditFields } from '../types';
import apiClient from './api-client';
import createService, { PagedQuery } from './http-service';

// Dates from and to the API are "yyyy-MM-dd" unless noted; money is in pesos with up to 2 decimals.

export type DebtStatus = 'Increased' | 'Decreased' | 'No change';

export interface CreditCard extends AuditFields {
    creditCardId: string;
    name: string;
    nickname: string;
    displayName: string;
    creditLimit: number | null;
    initialBalance: number;
    initialBalanceDate: string;
    statementCutoffDay: number | null;
    paymentDueDay: number | null;
    notes: string;
    // Calculated by the API from statements and payments.
    currentOutstanding: number;
    // Installment principal not yet charged to the SOA; currentOutstanding + installmentBalance = totalDebt.
    installmentBalance: number;
    totalDebt: number;
    remainingInstallmentObligation: number;
    activeInstallmentPlanCount: number;
    availableCredit: number | null;
    latestStatementBalance: number;
    latestStatementDate: string | null;
    // The latest statement cutoff, or the initial balance date before any statement.
    latestCutoffDate: string;
    statementCount: number;
    paymentCount: number;
    debtReduction: number;
    debtReductionPercent: number | null;
}

export interface CreditCardRequest {
    name: string;
    nickname?: string | null;
    creditLimit?: number | null;
    initialBalance: number;
    initialBalanceDate: string;
    statementCutoffDay?: number | null;
    paymentDueDay?: number | null;
    notes?: string | null;
}

// A completed statement-to-statement period.
export interface StatementPeriod {
    statementId: string;
    statementDate: string;
    periodStartDate: string;
    periodEndDate: string;
    previousCutoffDate: string;
    opensFromInitialBalance: boolean;
    openingBalance: number;
    totalPayments: number;
    paymentCount: number;
    // Debt-increasing charges net of refunds: SOA difference + payments + conversions - installment principal billed.
    estimatedNetActivity: number;
    closingBalance: number;
    // Bank SOA difference: closing - opening.
    netDebtMovement: number;
    // Installment conversions in the period: a reclassification, never a payment.
    installmentConversions: number;
    installmentConversionCount: number;
    installmentPrincipalBilled: number;
    installmentInterestBilled: number;
    installmentFeesBilled: number;
    installmentChargeCount: number;
    // Change in total debt (SOA + unbilled installments); debtStatus comes from this.
    adjustedDebtMovement: number;
    debtStatus: DebtStatus;
    // The SOA breakdown, when one was entered.
    hasBreakdown: boolean;
    purchases: number | null;
    interestCharges: number | null;
    fees: number | null;
    refundsAndCredits: number | null;
    otherAdjustments: number | null;
    // What the breakdown does not explain; 0 = matches the SOA; null = no breakdown.
    reconciliationDifference: number | null;
    installmentBalance: number;
    totalDebt: number;
    // Payments that settle this SOA (picked, or by default the next payments after its cutoff). Display only.
    paidTowardStatement: number;
    paidTowardStatementCount: number;
    // Converted to installments out of this SOA's balance instead of being paid.
    convertedFromStatement: number;
    // From the card's payment due day; null when it isn't set.
    dueDate: string | null;
    // Left to pay on the latest SOA only. On an older SOA the unpaid part is already inside the next SOA's
    // balance, so it shows as carried instead of being counted twice.
    amountLeftToPay: number;
    carriedToNextStatement: number;
    isFullyPaid: boolean;
    isLatest: boolean;
    notes: string;
}

// The period after the latest statement; its activity is unknown until the next statement.
export interface OpenPeriod {
    sinceDate: string;
    latestStatementId: string | null;
    openingBalance: number;
    paymentsSoFar: number;
    paymentCount: number;
    installmentConversionsSoFar: number;
    installmentChargesSoFar: number;
    currentOutstanding: number;
    installmentBalance: number;
    totalDebt: number;
    adjustedDebtMovementSoFar: number;
}

export interface CreditCardLedger {
    creditCardId: string;
    name: string;
    nickname: string;
    displayName: string;
    creditLimit: number | null;
    availableCredit: number | null;
    isActive: boolean;
    initialBalance: number;
    initialBalanceDate: string;
    // Initial balance plus the unbilled principal of plans converted before it.
    initialTotalDebt: number;
    paidTowardInitialBalance: number;
    convertedFromInitialBalance: number;
    currentOutstanding: number;
    installmentBalance: number;
    totalDebt: number;
    remainingInstallmentObligation: number;
    latestStatementBalance: number;
    latestStatementDate: string | null;
    statementCount: number;
    debtReduction: number;
    debtReductionPercent: number | null;
    periods: StatementPeriod[];
    openPeriod: OpenPeriod | null;
}

export interface CreditCardSummary {
    cardCount: number;
    totalOutstanding: number;
    totalInstallmentBalance: number;
    totalDebt: number;
    remainingInstallmentObligation: number;
    totalPayments: number;
    paymentCount: number;
    estimatedNetActivity: number;
    completedPeriodCount: number;
    // Bank SOA difference.
    netDebtMovement: number;
    installmentConversions: number;
    installmentConversionCount: number;
    // Change in total debt; debtStatus comes from this.
    adjustedDebtMovement: number;
    debtStatus: DebtStatus;
    // Initial total debt (installment balance included).
    initialTotalBalance: number;
    debtReduction: number;
    debtReductionPercent: number | null;
}

export interface CreditCardOverview {
    from: string | null;
    to: string | null;
    summary: CreditCardSummary;
    cards: CreditCardLedger[];
    // Month-end statement balances ("yyyy-MM"), then today's outstanding balance (isCurrent).
    balanceTrend: { month: string; date: string; balance: number; installmentBalance: number; totalDebt: number; isCurrent: boolean }[];
    // Completed periods grouped by the month of their cutoff.
    periodTotals: {
        month: string;
        periodCount: number;
        totalPayments: number;
        estimatedNetActivity: number;
        netDebtMovement: number;
        // Null when no statement in the month has a breakdown.
        purchases: number | null;
        installmentConversions: number;
        installmentPrincipalBilled: number;
        installmentInterestAndFees: number;
        adjustedDebtMovement: number;
        installmentBalance: number;
    }[];
}

export interface OverviewFilter {
    creditCardId?: string;
    from?: string;
    to?: string;
}

export interface CreditCardStatement extends Omit<AuditFields, 'isActive'> {
    creditCardStatementId: string;
    creditCardId: string;
    creditCardName: string;
    statementDate: string;
    periodStartDate: string;
    periodEndDate: string;
    openingBalance: number;
    closingBalance: number;
    purchases: number | null;
    interestCharges: number | null;
    fees: number | null;
    refundsAndCredits: number | null;
    otherAdjustments: number | null;
    notes: string;
}

// The optional SOA breakdown; null = not entered. Installment conversions and charges come from the plans.
export interface StatementBreakdown {
    purchases?: number | null;
    interestCharges?: number | null;
    fees?: number | null;
    refundsAndCredits?: number | null;
    otherAdjustments?: number | null;
}

export interface CreditCardStatementRequest extends StatementBreakdown {
    creditCardId: string;
    statementDate: string;
    periodEndDate: string;
    closingBalance: number;
    notes?: string | null;
}

export interface StatementPreview {
    // Derived: the day after the previous cutoff.
    periodStartDate: string;
    dueDate: string | null;
    previousBalance: number;
    previousCutoffDate: string;
    opensFromInitialBalance: boolean;
    previousStatementDate: string | null;
    paymentsSincePrevious: number;
    paymentCount: number;
    newBalance: number | null;
    estimatedNetActivity: number | null;
    netDebtMovement: number | null;
    installmentConversions: number;
    installmentConversionCount: number;
    installmentPrincipalBilled: number;
    installmentInterestBilled: number;
    installmentFeesBilled: number;
    adjustedDebtMovement: number | null;
    debtStatus: DebtStatus | null;
    reconciliationDifference: number | null;
    laterStatementCount: number;
    problem: string | null;
}

export interface StatementPreviewQuery extends StatementBreakdown {
    creditCardId: string;
    statementDate?: string;
    periodEndDate: string;
    closingBalance?: number | null;
    creditCardStatementId?: string;
}

export interface CreditCardPayment extends Omit<AuditFields, 'isActive'> {
    creditCardPaymentId: string;
    creditCardId: string;
    creditCardName: string;
    paymentDate: string;
    amount: number;
    paymentReference: string;
    notes: string;
    // The statement period it counts toward; null = pending the next statement.
    statementId: string | null;
    statementPeriodEndDate: string | null;
    statementDate: string | null;
    // On or before the card's initial balance date: already in that balance, so not counted.
    isBeforeInitialBalance: boolean;
    // The SOA picked as the one this payment settles; null = not picked.
    paysStatementId: string | null;
    // The bill it settles as shown: the picked SOA, else the latest SOA before the payment, else the initial balance.
    paysForStatementDate: string | null;
    paysForPeriodStartDate: string | null;
    paysForPeriodEndDate: string | null;
    paysForStatementBalance: number | null;
    paysInitialBalance: boolean;
    isPaysForPicked: boolean;
}

export interface CreditCardPaymentRequest {
    creditCardId: string;
    paymentDate: string;
    amount: number;
    paymentReference?: string | null;
    notes?: string | null;
    // Display only: which SOA the payment settles. It still counts toward the period it was posted in.
    paysStatementId?: string | null;
}

export type InstallmentPlanStatus = 'Active' | 'Completed' | 'Pre-terminated';

export interface InstallmentCharge {
    planId: string;
    number: number;
    date: string;
    principal: number;
    interest: number;
    fee: number;
    isPreTermination: boolean;
    total: number;
}

// Part of a card's balance converted into installments: a reclassification of debt, not a payment.
export interface CreditCardInstallmentPlan extends Omit<AuditFields, 'isActive'> {
    creditCardInstallmentPlanId: string;
    creditCardId: string;
    creditCardName: string;
    conversionDate: string;
    convertedAmount: number;
    termMonths: number;
    monthlyAmortization: number;
    processingFee: number;
    firstBillingDate: string;
    preTerminationDate: string | null;
    reference: string;
    notes: string;
    // Calculated from the schedule as of today.
    status: InstallmentPlanStatus;
    isPreExisting: boolean;
    billedCount: number;
    remainingCount: number;
    principalBilled: number;
    unbilledPrincipal: number;
    remainingInterest: number;
    remainingObligation: number;
    totalInterest: number;
    nextBillingDate: string | null;
    lastBillingDate: string | null;
    schedule: InstallmentCharge[];
}

export interface CreditCardInstallmentPlanRequest {
    creditCardId: string;
    conversionDate: string;
    convertedAmount: number;
    termMonths: number;
    monthlyAmortization: number;
    processingFee: number;
    firstBillingDate: string;
    preTerminationDate?: string | null;
    reference?: string | null;
    notes?: string | null;
}

export type PaymentFilters = {
    creditCardId?: string;
    from?: string;
    to?: string;
};

const cards = createService('credit-cards');
const statements = createService('credit-card-statements');
const payments = createService('credit-card-payments');
const installmentPlans = createService('credit-card-installment-plans');

export const creditCardService = {
    // Active cards by default; isActive '' lists archived ones too.
    getAll: (isActive: 'true' | 'false' | '' = 'true') => apiClient<CreditCard[]>(`credit-cards${isActive ? `?isActive=${isActive}` : ''}`),
    getPaginated: (query: PagedQuery) => cards.getPaginated<CreditCard>(query),
    getById: (id: string) => cards.getById<CreditCard>(id),
    getOverview: (filter: OverviewFilter) => cards.getWithQuery<CreditCardOverview>('overview', filter),
    create: (data: CreditCardRequest) => cards.create(data),
    update: (id: string, data: CreditCardRequest) => cards.update(id, data),
    setActive: (id: string, isActive: boolean) => cards.toggle(id, { isActive }),
    delete: (id: string) => cards.toggle(id, { isActive: false })
};

export const creditCardStatementService = {
    getById: (id: string) => statements.getById<CreditCardStatement>(id),
    getPreview: (query: StatementPreviewQuery) => statements.getWithQuery<StatementPreview>('preview', query),
    create: (data: CreditCardStatementRequest) => statements.create(data),
    update: (id: string, data: CreditCardStatementRequest) => statements.update(id, data),
    delete: (id: string) => statements.delete(id)
};

export const creditCardPaymentService = {
    getPaginated: (query: PagedQuery, filters?: PaymentFilters) => payments.getPaginated<CreditCardPayment>(query, filters),
    getById: (id: string) => payments.getById<CreditCardPayment>(id),
    create: (data: CreditCardPaymentRequest) => payments.create(data),
    update: (id: string, data: CreditCardPaymentRequest) => payments.update(id, data),
    delete: (id: string) => payments.delete(id)
};

export const creditCardInstallmentPlanService = {
    getAll: (creditCardId?: string) => apiClient<CreditCardInstallmentPlan[]>(`credit-card-installment-plans${creditCardId ? `?creditCardId=${creditCardId}` : ''}`),
    getById: (id: string) => installmentPlans.getById<CreditCardInstallmentPlan>(id),
    create: (data: CreditCardInstallmentPlanRequest) => installmentPlans.create(data),
    update: (id: string, data: CreditCardInstallmentPlanRequest) => installmentPlans.update(id, data),
    delete: (id: string) => installmentPlans.delete(id)
};

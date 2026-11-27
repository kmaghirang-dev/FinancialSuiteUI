import { AuditFields } from '../types';
import apiClient from './api-client';
import createService from './http-service';

// Dates from and to the API are "yyyy-MM-dd"; money is in pesos with up to 2 decimals.

export type LoanStatus = 'Active' | 'FullyPaid' | 'Inactive';
export type TermUnit = 'Years' | 'Months';
export type LoanPeriodStatus = 'Paid' | 'Overpaid' | 'CoveredByAdvance' | 'Underpaid' | 'NotPaid' | 'Upcoming';

export interface Loan extends AuditFields {
    loanId: string;
    name: string;
    loanTypeId: string;
    loanTypeName: string;
    // The loan type applies advance automatically to months that come due.
    supportsAutoDeduction: boolean;
    totalAmount: number;
    monthlyAmortization: number;
    termMonths: number;
    termUnit: TermUnit;
    startDate: string;
    paymentDueDay: number;
    paymentMethod: string;
    notes: string;
    status: LoanStatus;
    // Calculated by the API from payments and advance deductions.
    termDisplay: string;
    finalAmortization: number;
    firstDueDate: string;
    lastDueDate: string;
    // 0 = under 1 year, 1..9 = years, 10 = 10 years or more.
    durationBracket: number;
    totalPaid: number;
    totalApplied: number;
    totalAdvanceUsed: number;
    totalWithdrawn: number;
    totalDeposited: number;
    advanceBalance: number;
    remainingBalance: number;
    monthsPaid: number;
    remainingMonths: number;
    progressPercent: number;
    amountPaidPercent: number;
    // Unpaid months, in order, the advance balance fully covers, and what is left after them.
    monthsInAdvance: number;
    advanceLeftover: number;
    requiredToDate: number;
    // Everything paid − everything due so far: positive = ahead, negative = behind.
    aheadBehind: number;
    overdueAmount: number;
    overdueMonths: number;
    nextDuePeriod: number | null;
    nextDueDate: string | null;
    nextDueAmount: number | null;
    // Default month for a new payment.
    nextUnpaidPeriod: number;
}

export interface LoanPeriod {
    periodNumber: number;
    dueDate: string;
    required: number;
    cashPaid: number;
    cashApplied: number;
    advanceAdded: number;
    advanceUsed: number;
    // Withdrawals from and deposits to the advance since the previous month's due date.
    withdrawn: number;
    deposited: number;
    // cashPaid + advanceUsed − required; null for an untouched future month.
    difference: number | null;
    stillDue: number;
    advanceBalance: number;
    status: LoanPeriodStatus;
    isDue: boolean;
    isCurrent: boolean;
}

export interface LoanPayment extends Omit<AuditFields, 'isActive'> {
    loanPaymentId: string;
    loanId: string;
    periodNumber: number;
    paymentDate: string;
    amount: number;
    appliedAmount: number;
    advanceAmount: number;
    referenceNumber: string;
    notes: string;
}

export interface LoanAdvanceDeduction {
    loanAdvanceDeductionId: string;
    loanId: string;
    periodNumber: number;
    amount: number;
    deductionDate: string;
    isReversed: boolean;
    reversedDate: string | null;
    reversalReason: string;
    createdBy: string;
    dateCreated: string;
    updatedBy: string;
}

export type AdjustmentType = 'Withdrawal' | 'Deposit';

// Money taken out of (Withdrawal) or put back into (Deposit) the advance outside the monthly payments.
export interface LoanAdvanceAdjustment extends Omit<AuditFields, 'isActive'> {
    loanAdvanceAdjustmentId: string;
    loanId: string;
    adjustmentDate: string;
    type: AdjustmentType;
    amount: number;
    notes: string;
}

export interface LoanAdvanceAdjustmentRequest {
    loanId?: string;
    type: AdjustmentType;
    adjustmentDate: string;
    amount: number;
    notes?: string | null;
}

export interface LoanDetail extends Loan {
    periods: LoanPeriod[];
    payments: LoanPayment[];
    advanceDeductions: LoanAdvanceDeduction[];
    advanceAdjustments: LoanAdvanceAdjustment[];
}

export interface LoanSummary {
    loanCount: number;
    activeCount: number;
    fullyPaidCount: number;
    inactiveCount: number;
    totalBorrowed: number;
    totalPaid: number;
    totalRemaining: number;
    monthlyObligation: number;
    totalAdvanceBalance: number;
    totalOverdue: number;
    behindCount: number;
}

export interface LoanMonthRow {
    loanId: string;
    loanName: string;
    durationBracket: number;
    periodNumber: number;
    termMonths: number;
    dueDate: string;
    required: number;
    cashPaid: number;
    advanceUsed: number;
    difference: number | null;
    stillDue: number;
    status: LoanPeriodStatus;
}

export interface LoanOverview {
    summary: LoanSummary;
    loans: Loan[];
    month: {
        month: string;
        totalRequired: number;
        totalCashPaid: number;
        totalAdvanceUsed: number;
        totalStillDue: number;
        rows: LoanMonthRow[];
    };
}

// Any one of totalAmount, monthlyAmortization and termValue may be null; the API calculates it from the other two.
export interface LoanRequest {
    name: string;
    loanTypeId: string;
    totalAmount: number | null;
    monthlyAmortization: number | null;
    termValue: number | null;
    termUnit: TermUnit;
    startDate: string;
    paymentDueDay: number;
    paymentMethod?: string | null;
    notes?: string | null;
    // Update only: Inactive is kept; anything else follows the balance.
    status?: LoanStatus;
}

export interface LoanPaymentRequest {
    loanId?: string;
    // Null on create = the first month not yet fully covered.
    periodNumber: number | null;
    paymentDate: string;
    amount: number;
    referenceNumber?: string | null;
    notes?: string | null;
}

const loans = createService('loans');
const payments = createService('loan-payments');
const adjustments = createService('loan-advance-adjustments');

export const loanService = {
    getOverview: (month?: string, includeArchived = false) => loans.getWithQuery<LoanOverview>('overview', { month, includeArchived: includeArchived || undefined }),
    getById: (id: string) => loans.getById<LoanDetail>(id),
    create: (data: LoanRequest) => loans.create(data),
    update: (id: string, data: LoanRequest) => loans.update(id, data),
    setActive: (id: string, isActive: boolean) => loans.toggle(id, { isActive }),
    delete: (id: string) => loans.toggle(id, { isActive: false }),
    // Uses the advance balance on due months that are still short; returns the number of deductions made.
    applyAdvance: (id: string) => apiClient<number>(`loans/${id}/apply-advance`, { method: 'POST' })
};

export const loanPaymentService = {
    create: (data: LoanPaymentRequest) => payments.create(data),
    update: (id: string, data: LoanPaymentRequest) => payments.update(id, data),
    delete: (id: string) => payments.delete(id)
};

export const loanAdvanceDeductionService = {
    reverse: (id: string, reason: string) => apiClient<void>(`loan-advance-deductions/reverse/${id}`, { method: 'PATCH', body: JSON.stringify({ reason }) })
};

export const loanAdvanceAdjustmentService = {
    create: (data: LoanAdvanceAdjustmentRequest) => adjustments.create(data),
    update: (id: string, data: LoanAdvanceAdjustmentRequest) => adjustments.update(id, data),
    delete: (id: string) => adjustments.delete(id)
};

import createService, { PagedQuery } from './http-service';
import apiClient from './api-client';

// Dates from and to the API are "yyyy-MM-dd"; money is in pesos with up to 2 decimals. Amounts are always positive:
// transactionType says whether money came in (Income) or went out (Expense).

export type TransactionType = 'Income' | 'Expense';
export type FrequencyUnit = 'Day' | 'Week' | 'Month' | 'Year';
export type ScheduleStatus = 'Active' | 'Disabled' | 'Ended' | 'Archived';

export const TYPE_LABEL: Record<TransactionType, string> = { Income: 'Money In', Expense: 'Money Out' };

export interface LedgerTransaction {
    ledgerTransactionId: string;
    transactionType: TransactionType;
    transactionDate: string;
    description: string;
    amount: number;
    categoryId: string;
    categoryName: string;
    // Subcategory; null when the category has none.
    categoryDetailId: string | null;
    categoryDetailName: string;
    paymentMethodId: string;
    paymentMethodName: string;
    // Manual, Recurring or Loan.
    source: string;
    // Set when the row mirrors a loan payment; it is changed only through the Loan Tracker.
    loanPaymentId: string | null;
    loanId: string | null;
    loanName: string;
    scheduledPaymentId: string | null;
    scheduledPaymentName: string;
    // Set on rows a recurring payment generated for that billing date.
    scheduledPeriodDate: string | null;
    externalReference: string;
    remarks: string;
    createdBy: string;
    dateCreated: string;
    updatedBy: string;
    dateUpdated: string;
}

export interface LedgerTransactionRequest {
    transactionType: TransactionType;
    transactionDate: string;
    description: string;
    amount: number;
    categoryId: string;
    categoryDetailId: string | null;
    paymentMethodId: string;
    scheduledPaymentId?: string | null;
    externalReference?: string | null;
    remarks?: string | null;
}

export interface LedgerTransactionFilters {
    from?: string;
    to?: string;
    transactionType?: TransactionType;
    categoryId?: string;
    paymentMethodId?: string;
    scheduledPaymentId?: string;
}

export interface LedgerOption {
    id: string;
    code: string;
    name: string;
}

export interface LedgerCategoryOption {
    categoryId: string;
    name: string;
    // Empty when the category has no subcategories (then none is required).
    subcategories: LedgerOption[];
}

export interface LedgerOptions {
    moneyInPaymentMethods: LedgerOption[];
    moneyOutPaymentMethods: LedgerOption[];
    incomeCategories: LedgerCategoryOption[];
    expenseCategories: LedgerCategoryOption[];
}

export const categoriesFor = (options: LedgerOptions, type: TransactionType | null | undefined) => (type === 'Income' ? options.incomeCategories : type === 'Expense' ? options.expenseCategories : []);
export const paymentMethodsFor = (options: LedgerOptions, type: TransactionType | null | undefined) => (type === 'Income' ? options.moneyInPaymentMethods : type === 'Expense' ? options.moneyOutPaymentMethods : []);

export interface LedgerTotals {
    totalIncome: number;
    totalExpenses: number;
    netCashFlow: number;
    // Parts of the totals that came from recurring payments.
    recurringExpenses: number;
    recurringIncome: number;
}

export interface LedgerMonth extends LedgerTotals {
    month: number;
}

export interface LedgerBreakdown {
    id: string;
    name: string;
    // For subcategories: the category they belong to.
    categoryName: string;
    amount: number;
    count: number;
}

export interface LedgerReport {
    year: number;
    month: number | null;
    period: LedgerTotals;
    previousPeriod: LedgerTotals;
    months: LedgerMonth[];
    expensesByCategory: LedgerBreakdown[];
    expensesByDetail: LedgerBreakdown[];
    expensesByPaymentMethod: LedgerBreakdown[];
    incomeByCategory: LedgerBreakdown[];
    incomeByDetail: LedgerBreakdown[];
    incomeByPaymentMethod: LedgerBreakdown[];
}

export interface ScheduledPayment {
    scheduledPaymentId: string;
    transactionType: TransactionType;
    name: string;
    amount: number;
    categoryId: string;
    categoryName: string;
    categoryDetailId: string | null;
    categoryDetailName: string;
    paymentMethodId: string;
    paymentMethodName: string;
    frequencyUnit: FrequencyUnit;
    frequencyInterval: number;
    startDate: string;
    // The next transaction that will be added; null once the end date has passed.
    nextGenerationDate: string | null;
    endDate: string | null;
    // Recurring ON/OFF.
    isEnabled: boolean;
    remarks: string;
    isActive: boolean;
    status: ScheduleStatus;
    monthlyEquivalent: number;
    totalToDate: number;
    transactionCount: number;
}

export interface ScheduledPaymentRequest {
    transactionType: TransactionType;
    name: string;
    amount: number;
    categoryId: string;
    categoryDetailId: string | null;
    paymentMethodId: string;
    frequencyUnit: FrequencyUnit;
    frequencyInterval: number;
    nextTransactionDate: string;
    endDate?: string | null;
    remarks?: string | null;
    // Create only.
    isEnabled?: boolean;
}

export interface UpcomingScheduledPayment {
    scheduledPaymentId: string;
    transactionType: TransactionType;
    name: string;
    date: string;
    amount: number;
    paymentMethodName: string;
}

export interface ScheduledPaymentOverview {
    upcomingDays: number;
    activeCount: number;
    disabledCount: number;
    monthlyMoneyIn: number;
    monthlyMoneyOut: number;
    upcoming: UpcomingScheduledPayment[];
    items: ScheduledPayment[];
}

const transactions = createService('ledger-transactions');
const schedules = createService('scheduled-payments');

export const LEDGER_PAGE_SIZES = [10, 30, 50, 100];

export const ledgerService = {
    // The table sorts by camelCase field names; the API expects the entity's property names (TransactionDate).
    getPaginated: (query: PagedQuery, filters: LedgerTransactionFilters) =>
        transactions.getPaginated<LedgerTransaction>({ ...query, sortBy: query.sortBy && query.sortBy[0].toUpperCase() + query.sortBy.slice(1) }, filters as Record<string, string | undefined>),
    getReport: (year: number, month: number | null) => transactions.getWithQuery<LedgerReport>('report', { year, month: month ?? undefined }),
    getOptions: () => apiClient<LedgerOptions>('ledger-transactions/options'),
    create: (data: LedgerTransactionRequest) => transactions.create(data),
    update: (id: string, data: LedgerTransactionRequest) => transactions.update(id, data),
    delete: (id: string) => transactions.delete(id)
};

export const scheduledPaymentService = {
    // Active recurring payments; used to link a transaction to one.
    getAll: () => apiClient<ScheduledPayment[]>('scheduled-payments?isActive=true'),
    getOverview: (days = 30) => schedules.getWithQuery<ScheduledPaymentOverview>('overview', { days }),
    create: (data: ScheduledPaymentRequest) => schedules.create(data),
    update: (id: string, data: ScheduledPaymentRequest) => schedules.update(id, data),
    // Recurring ON/OFF: OFF keeps every generated row; ON resumes at the next billing date.
    setEnabled: (id: string, isEnabled: boolean) => apiClient<void>(`scheduled-payments/${id}/enabled`, { method: 'PATCH', body: JSON.stringify({ isEnabled }) }),
    // Archive: kept with its history, stops generating.
    archive: (id: string) => schedules.delete(id)
};

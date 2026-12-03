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
    // The category chosen in the tree (any depth); the fields below describe it.
    transactionCategoryId: string;
    // Top-level category.
    categoryId: string;
    categoryName: string;
    // The chosen category when it is below the top level; null otherwise.
    categoryDetailId: string | null;
    // Path below the top level ("Electricity", "Utilities › Electricity").
    categoryDetailName: string;
    // Full path ("Bills › Electricity").
    categoryPath: string;
    paymentMethodId: string;
    paymentMethodName: string;
    // Manual, Recurring, Loan or Installment.
    source: string;
    // Set when the row mirrors a loan payment; it is changed only through the Loan Tracker.
    loanPaymentId: string | null;
    loanId: string | null;
    loanName: string;
    scheduledPaymentId: string | null;
    scheduledPaymentName: string;
    // Set on rows a recurring payment generated for that billing date.
    scheduledPeriodDate: string | null;
    // Set on the months of an installment (changed only through it): month installmentNumber of installmentTermMonths.
    ledgerInstallmentId: string | null;
    installmentNumber: number | null;
    installmentTermMonths: number | null;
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
    transactionCategoryId: string;
    paymentMethodId: string;
    scheduledPaymentId?: string | null;
    // Create only: the saved transaction the form was filled from.
    savedTransactionId?: string | null;
    externalReference?: string | null;
    remarks?: string | null;
}

export interface LedgerTransactionFilters {
    from?: string;
    to?: string;
    transactionType?: TransactionType;
    // Any category; rows in it or below it match.
    categoryId?: string;
    paymentMethodId?: string;
    scheduledPaymentId?: string;
}

export interface LedgerOption {
    id: string;
    code: string;
    name: string;
}

// One active category of the tree. Only a category without children can be chosen for a transaction.
export interface LedgerCategoryOption {
    id: string;
    code: string;
    name: string;
    // "Bills › Electricity"
    path: string;
    children: LedgerCategoryOption[];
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
    transactionCategoryId: string;
    categoryId: string;
    categoryName: string;
    categoryDetailId: string | null;
    categoryDetailName: string;
    categoryPath: string;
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
    transactionCategoryId: string;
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

// A reusable Money In / Money Out template; choosing it fills the transaction form.
export interface SavedTransaction {
    savedTransactionId: string;
    transactionType: TransactionType;
    name: string;
    description: string;
    // Default amount; null when it changes every time.
    amount: number | null;
    transactionCategoryId: string;
    categoryName: string;
    categoryDetailName: string;
    categoryPath: string;
    // False when the category was deactivated after saving.
    categoryIsActive: boolean;
    paymentMethodId: string | null;
    paymentMethodName: string;
    // Day of the month it is due (1-31); null when not expected every month.
    dueDay: number | null;
    remarks: string;
    isActive: boolean;
}

// A saved transaction with a due day not recorded yet in the month asked for.
export interface PendingSavedTransaction {
    savedTransaction: SavedTransaction;
    dueDate: string;
    isOverdue: boolean;
}

export interface SavedTransactionRequest {
    transactionType: TransactionType;
    name: string;
    description?: string | null;
    amount?: number | null;
    transactionCategoryId: string;
    paymentMethodId?: string | null;
    dueDay?: number | null;
    remarks?: string | null;
}

// An amount paid or received over a number of months; each month is a ledger row sharing ledgerInstallmentId.
export interface LedgerInstallmentMonth {
    ledgerTransactionId: string;
    installmentNumber: number;
    transactionDate: string;
    amount: number;
    remarks: string;
    // Due on or before today.
    isPast: boolean;
}

export interface LedgerInstallment {
    ledgerInstallmentId: string;
    transactionType: TransactionType;
    name: string;
    transactionCategoryId: string;
    categoryPath: string;
    categoryIsActive: boolean;
    paymentMethodId: string;
    paymentMethodName: string;
    firstDueDate: string;
    lastDueDate: string | null;
    termMonths: number;
    // The usual monthly amount (months added later get it); individual months may differ.
    monthlyAmount: number;
    // Sum of the months.
    totalAmount: number;
    pastCount: number;
    pastAmount: number;
    remainingAmount: number;
    nextDueDate: string | null;
    status: 'Active' | 'Completed';
    remarks: string;
    months: LedgerInstallmentMonth[];
}

export interface LedgerInstallmentRequest {
    transactionType: TransactionType;
    name: string;
    transactionCategoryId: string;
    paymentMethodId: string;
    firstDueDate: string;
    termMonths: number;
    remarks?: string | null;
}

// Which months a new amount applies to.
export type InstallmentAmountScope = 'ThisMonth' | 'ThisAndLater' | 'AllMonths';

// A category in the management tree (active or not).
export interface LedgerCategoryNode {
    id: string;
    // Null for a top-level category.
    parentId: string | null;
    transactionType: TransactionType;
    code: string;
    name: string;
    path: string;
    depth: number;
    isActive: boolean;
    // Added by the seeder; only the owner account can change these.
    isSystem: boolean;
    // Transactions, recurring payments and saved transactions that use it directly.
    usageCount: number;
    children: LedgerCategoryNode[];
}

export interface LedgerCategoryTree {
    incomeCategories: LedgerCategoryNode[];
    expenseCategories: LedgerCategoryNode[];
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

export const savedTransactionService = {
    // Active only, for the Money In / Money Out form; all for the Saved Transactions page.
    getAll: (activeOnly = false) => apiClient<SavedTransaction[]>(activeOnly ? 'saved-transactions?isActive=true' : 'saved-transactions'),
    getPending: (year: number, month: number, transactionType: TransactionType) => apiClient<PendingSavedTransaction[]>(`saved-transactions/pending?year=${year}&month=${month}&transactionType=${transactionType}`),
    create: (data: SavedTransactionRequest) => apiClient<void>('saved-transactions', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: string, data: SavedTransactionRequest) => apiClient<void>(`saved-transactions/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
    setActive: (id: string, isActive: boolean) => apiClient<void>(`saved-transactions/toggle/${id}`, { method: 'PATCH', body: JSON.stringify({ isActive }) }),
    delete: (id: string) => apiClient<void>(`saved-transactions/${id}`, { method: 'DELETE' })
};

export const ledgerInstallmentService = {
    getAll: () => apiClient<LedgerInstallment[]>('ledger-installments'),
    getById: (id: string) => apiClient<LedgerInstallment>(`ledger-installments/${id}`),
    // Exactly one of totalAmount (split over the months) or monthlyAmount.
    create: (data: LedgerInstallmentRequest & { totalAmount: number | null; monthlyAmount: number | null }) => apiClient<void>('ledger-installments', { method: 'POST', body: JSON.stringify(data) }),
    // Applies to every month; more months are added at the monthly amount, fewer remove the last (future) months.
    update: (id: string, data: LedgerInstallmentRequest) => apiClient<void>(`ledger-installments/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
    updateMonth: (id: string, number: number, data: { amount: number; scope: InstallmentAmountScope; remarks: string | null }) =>
        apiClient<void>(`ledger-installments/${id}/months/${number}`, { method: 'PATCH', body: JSON.stringify(data) }),
    delete: (id: string) => apiClient<void>(`ledger-installments/${id}`, { method: 'DELETE' })
};

export const ledgerCategoryService = {
    getTree: () => apiClient<LedgerCategoryTree>('ledger-categories'),
    create: (data: { transactionType: TransactionType; parentId: string | null; name: string }) => apiClient<{ id: string }>('ledger-categories', { method: 'POST', body: JSON.stringify(data) }),
    // parentId null = top level. Moving keeps Money In / Money Out.
    update: (id: string, data: { name: string; parentId: string | null }) => apiClient<void>(`ledger-categories/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
    setActive: (id: string, isActive: boolean) => apiClient<void>(`ledger-categories/toggle/${id}`, { method: 'PATCH', body: JSON.stringify({ isActive }) }),
    delete: (id: string) => apiClient<void>(`ledger-categories/${id}`, { method: 'DELETE' })
};

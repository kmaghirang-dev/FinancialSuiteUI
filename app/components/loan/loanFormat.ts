import { LoanPeriodStatus, LoanStatus, TermUnit } from '@/app/services/loan.service';

// One color per year of term (API LoanTerms.DurationBracket): index 0 = under 1 year, 1..9 = years, 10 = 10+ years.
// All are dark enough for white text (WCAG AA).
export const DURATION_COLORS = ['#475569', '#0f766e', '#1d4ed8', '#6d28d9', '#b45309', '#be123c', '#15803d', '#0e7490', '#a21caf', '#c2410c', '#1e293b'];

export const durationColor = (bracket: number) => DURATION_COLORS[Math.min(Math.max(bracket, 0), DURATION_COLORS.length - 1)];

export const durationLabel = (bracket: number) => (bracket <= 0 ? 'Under 1 year' : bracket >= 10 ? '10+ years' : bracket === 1 ? '1 year' : `${bracket} years`);

export const PERIOD_STATUS: Record<LoanPeriodStatus, { label: string; className: string; icon: string }> = {
    Paid: { label: 'Paid', className: 'loan-status-paid', icon: 'pi pi-check' },
    Overpaid: { label: 'Overpaid', className: 'loan-status-overpaid', icon: 'pi pi-arrow-up' },
    CoveredByAdvance: { label: 'Covered by advance', className: 'loan-status-advance', icon: 'pi pi-forward' },
    Underpaid: { label: 'Underpaid', className: 'loan-status-underpaid', icon: 'pi pi-exclamation-circle' },
    NotPaid: { label: 'Not paid (overdue)', className: 'loan-status-notpaid', icon: 'pi pi-times' },
    Upcoming: { label: 'Upcoming', className: 'loan-status-upcoming', icon: 'pi pi-clock' }
};

export const LOAN_STATUS: Record<LoanStatus, { label: string; severity: 'success' | 'info' | null }> = {
    Active: { label: 'Active', severity: 'info' },
    FullyPaid: { label: 'Fully paid', severity: 'success' },
    Inactive: { label: 'Inactive', severity: null }
};

// "1 Year", "3 Years", "18 Months"
export const termDisplay = (months: number, unit: TermUnit) => {
    if (unit === 'Years' && months % 12 === 0) return months === 12 ? '1 Year' : `${months / 12} Years`;
    return months === 1 ? '1 Month' : `${months} Months`;
};

export const MAX_TERM_MONTHS = 600;

export interface ResolvedTerms {
    totalAmount: number;
    monthlyAmortization: number;
    termMonths: number;
    termUnit: TermUnit;
    finalAmortization: number;
}

const toCents = (value: number) => Math.round(value * 100);

// Mirrors the API's LoanTerms.Resolve (principal only, last month absorbs rounding), worked in centavos so the
// preview matches what the API stores. Returns an error message instead when the values do not fit together.
export const resolveTerms = (totalAmount: number | null, monthlyAmortization: number | null, termValue: number | null, termUnit: TermUnit): ResolvedTerms | string => {
    const missing = [totalAmount, monthlyAmortization, termValue].filter((v) => v === null || v === undefined).length;
    if (missing > 1) return 'Enter at least two of total amount, monthly amortization and term.';
    if ((totalAmount ?? 1) <= 0 || (monthlyAmortization ?? 1) <= 0 || (termValue ?? 1) <= 0) return 'Total amount, monthly amortization and term must be greater than 0.';

    let months: number;
    let total: number;
    let amortization: number;

    if (termValue === null) {
        total = toCents(totalAmount!);
        amortization = toCents(monthlyAmortization!);
        months = Math.ceil(total / amortization);
        if (months > MAX_TERM_MONTHS) return `The term would be longer than ${MAX_TERM_MONTHS} months.`;
    } else {
        months = termUnit === 'Years' ? termValue * 12 : termValue;
        if (months > MAX_TERM_MONTHS) return `The term cannot be longer than ${MAX_TERM_MONTHS} months.`;
        if (totalAmount === null) {
            amortization = toCents(monthlyAmortization!);
            total = amortization * months;
        } else if (monthlyAmortization === null) {
            total = toCents(totalAmount);
            amortization = Math.ceil(total / months);
        } else {
            total = toCents(totalAmount);
            amortization = toCents(monthlyAmortization);
        }
    }

    const final = total - amortization * (months - 1);
    if (final <= 0 || final > amortization) {
        const fmt = (cents: number) => (cents / 100).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        return `For ${months} months of ${fmt(amortization)}, the total amount must be more than ${fmt(amortization * (months - 1))} and at most ${fmt(amortization * months)}.`;
    }

    return {
        totalAmount: total / 100,
        monthlyAmortization: amortization / 100,
        termMonths: months,
        termUnit: termUnit === 'Years' && months % 12 === 0 ? 'Years' : 'Months',
        finalAmortization: final / 100
    };
};

// Mirrors LoanTerms.DueDate: month 1 is the first due day on or after the start date, clamped to the month's end.
export const dueDate = (start: Date, dueDay: number, period: number) => {
    const onDay = (year: number, month: number) => new Date(year, month, Math.min(dueDay, new Date(year, month + 1, 0).getDate()));
    const first = onDay(start.getFullYear(), start.getMonth());
    const firstMonth = first < start ? new Date(start.getFullYear(), start.getMonth() + 1, 1) : new Date(start.getFullYear(), start.getMonth(), 1);
    return onDay(firstMonth.getFullYear(), firstMonth.getMonth() + period - 1);
};

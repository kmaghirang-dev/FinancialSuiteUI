import { z } from 'zod';
import { FormFieldConfig } from '@/app/components/crud/FormField';
import { CreditCard, CreditCardPayment, CreditCardPaymentRequest, StatementPeriod } from '@/app/services/credit-card.service';
import { cardOptions } from './CreditCardFilterBar';
import { formatDate, formatPeso, formatSoaMonth, parseApiDate, toApiDate, today } from './format';

export interface PaymentForm {
    creditCardId: string;
    paymentDate: Date;
    amount: number;
    // '' or null = not picked: the latest SOA before the payment date is assumed.
    paysStatementId: string | null;
    paymentReference: string;
    notes: string;
}

// Mirrors CreditCardPaymentFieldsValidator. Any past date is allowed, so late entries can be recorded; a payment
// on or before the card's initial balance date is kept but not counted (it is already in that balance).
export const paymentSchema = z.object({
    creditCardId: z.string({ required_error: 'Credit card is required', invalid_type_error: 'Credit card is required' }).min(1, 'Credit card is required'),
    paymentDate: z.date({ invalid_type_error: 'Payment date is required', required_error: 'Payment date is required' }).refine((date) => date <= today(), 'Payment date cannot be in the future'),
    amount: z.number({ invalid_type_error: 'Amount is required' }).gt(0, 'Amount must be greater than 0').max(999_999_999_999.99, 'Amount is too large'),
    paysStatementId: z.string().nullable(),
    paymentReference: z.string().max(100, 'Reference must be at most 100 characters'),
    notes: z.string().max(1000, 'Notes must be at most 1000 characters')
});

// Statements per card id, newest first, for the "Pays for" list.
export type StatementsByCard = Record<string, StatementPeriod[]>;

const AUTO = { label: 'Latest SOA before the payment date (default)', value: '' };

// Only statements cut off before the payment can be paid by it: a payment on or before a cutoff is already in that SOA.
const paysForOptions = (statementsByCard: StatementsByCard) => (values: Record<string, any>) => {
    const paymentDate: Date | null = values.paymentDate ?? null;
    const statements = (statementsByCard[values.creditCardId] ?? []).filter((s) => !paymentDate || parseApiDate(s.periodEndDate) < paymentDate);
    return [AUTO, ...statements.map((s) => ({ label: `${formatSoaMonth(s.statementDate)} · ${formatPeso(s.closingBalance)}${s.dueDate ? ` · due ${formatDate(s.dueDate)}` : ''}`, value: s.statementId }))];
};

// includeArchived keeps archived cards selectable, so an existing payment on one can still be edited.
export const paymentFields = (cards: CreditCard[], includeArchived = false, statementsByCard: StatementsByCard = {}): FormFieldConfig[] => {
    const options = cardOptions(cards.filter((card) => includeArchived || card.isActive));
    return [
        { name: 'creditCardId', label: 'Credit card', type: 'select', required: true, options, placeholder: 'Select a card' },
        { name: 'paymentDate', label: 'Payment date', type: 'date', required: true, maxDate: today(), half: true },
        { name: 'amount', label: 'Amount (₱)', type: 'decimal', required: true, min: 0, half: true },
        { name: 'paysStatementId', label: 'Pays for SOA', type: 'select', optionsFor: paysForOptions(statementsByCard), resetWhenChanged: ['creditCardId'], placeholder: AUTO.label },
        { name: 'paymentReference', label: 'Reference', type: 'text', maxLength: 100, placeholder: 'Optional, e.g. a confirmation number' },
        { name: 'notes', label: 'Notes', type: 'textarea', maxLength: 1000 }
    ];
};

export const paymentDefaults = (creditCardId = ''): PaymentForm => ({ creditCardId, paymentDate: today(), amount: null as unknown as number, paysStatementId: '', paymentReference: '', notes: '' });

export const paymentToForm = (payment: CreditCardPayment): PaymentForm => ({
    creditCardId: payment.creditCardId,
    paymentDate: parseApiDate(payment.paymentDate),
    amount: payment.amount,
    paysStatementId: payment.paysStatementId ?? '',
    paymentReference: payment.paymentReference ?? '',
    notes: payment.notes ?? ''
});

export const paymentToRequest = (form: PaymentForm): CreditCardPaymentRequest => ({
    creditCardId: form.creditCardId,
    paymentDate: toApiDate(form.paymentDate),
    amount: form.amount,
    paysStatementId: form.paysStatementId || null,
    paymentReference: form.paymentReference || null,
    notes: form.notes || null
});

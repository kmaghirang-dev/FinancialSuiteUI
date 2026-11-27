import { z } from 'zod';
import { FormFieldConfig } from '@/app/components/crud/FormField';
import { CreditCard, CreditCardInstallmentPlan, CreditCardInstallmentPlanRequest } from '@/app/services/credit-card.service';
import { cardOptions } from './CreditCardFilterBar';
import { parseApiDate, toApiDate, today } from './format';

export interface InstallmentPlanForm {
    creditCardId: string;
    conversionDate: Date;
    convertedAmount: number;
    termMonths: number;
    monthlyAmortization: number;
    processingFee: number;
    firstBillingDate: Date;
    preTerminationDate: Date | null;
    reference: string;
    notes: string;
}

const MAX_AMOUNT = 999_999_999_999.99;

// Mirrors CreditCardInstallmentPlanFieldsValidator.
export const installmentPlanSchema = z
    .object({
        creditCardId: z.string({ required_error: 'Credit card is required', invalid_type_error: 'Credit card is required' }).min(1, 'Credit card is required'),
        conversionDate: z.date({ invalid_type_error: 'Conversion date is required', required_error: 'Conversion date is required' }).refine((date) => date <= today(), 'Conversion date cannot be in the future'),
        convertedAmount: z.number({ invalid_type_error: 'Converted amount is required' }).gt(0, 'Converted amount must be greater than 0').max(MAX_AMOUNT, 'Amount is too large'),
        termMonths: z.number({ invalid_type_error: 'Term is required' }).int('Term must be a whole number of months').min(1, 'Term must be at least 1 month').max(120, 'Term must be at most 120 months'),
        monthlyAmortization: z.number({ invalid_type_error: 'Monthly amortization is required' }).gt(0, 'Monthly amortization must be greater than 0').max(MAX_AMOUNT, 'Amount is too large'),
        processingFee: z.number({ invalid_type_error: 'Enter 0 if there is no fee' }).min(0, 'Fee cannot be negative').max(MAX_AMOUNT, 'Amount is too large'),
        firstBillingDate: z.date({ invalid_type_error: 'First billing date is required', required_error: 'First billing date is required' }),
        preTerminationDate: z.date().nullable(),
        reference: z.string().max(100, 'Reference must be at most 100 characters'),
        notes: z.string().max(1000, 'Notes must be at most 1000 characters')
    })
    .superRefine((form, ctx) => {
        if (form.monthlyAmortization * form.termMonths < form.convertedAmount)
            ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['monthlyAmortization'], message: 'Monthly amortization × term must be at least the converted amount' });
        if (form.firstBillingDate < form.conversionDate) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['firstBillingDate'], message: 'First billing must be on or after the conversion date' });
        if (form.preTerminationDate && form.preTerminationDate < form.conversionDate) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['preTerminationDate'], message: 'Pre-termination must be on or after the conversion date' });
        if (form.preTerminationDate && form.preTerminationDate > today()) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['preTerminationDate'], message: 'Pre-termination date cannot be in the future' });
    });

export const installmentPlanFields = (cards: CreditCard[], includeArchived = false): FormFieldConfig[] => {
    const options = cardOptions(cards.filter((card) => includeArchived || card.isActive));
    return [
        { name: 'creditCardId', label: 'Credit card', type: 'select', required: true, options, placeholder: 'Select a card' },
        { name: 'conversionDate', label: 'Conversion date', type: 'date', required: true, maxDate: today(), half: true },
        { name: 'convertedAmount', label: 'Converted amount (₱)', type: 'decimal', required: true, min: 0, half: true, placeholder: 'Taken off the revolving balance' },
        { name: 'termMonths', label: 'Term', type: 'integer', required: true, min: 1, max: 120, suffix: ' months', half: true, quickValues: [3, 6, 12, 24].map((value) => ({ label: String(value), value })) },
        { name: 'monthlyAmortization', label: 'Monthly amortization (₱)', type: 'decimal', required: true, min: 0, half: true, placeholder: 'Billed each month, interest included' },
        { name: 'processingFee', label: 'Processing fee (₱)', type: 'decimal', min: 0, half: true },
        { name: 'firstBillingDate', label: 'First billing date', type: 'date', required: true, half: true },
        { name: 'preTerminationDate', label: 'Pre-termination date', type: 'date', maxDate: today(), half: true, placeholder: 'Only if paid off early' },
        { name: 'reference', label: 'Reference', type: 'text', maxLength: 100, half: true, placeholder: 'Optional, e.g. the bank reference number' },
        { name: 'notes', label: 'Notes', type: 'textarea', maxLength: 1000 }
    ];
};

export const installmentPlanDefaults = (creditCardId = ''): InstallmentPlanForm => ({
    creditCardId,
    conversionDate: today(),
    convertedAmount: null as unknown as number,
    termMonths: 12,
    monthlyAmortization: null as unknown as number,
    processingFee: 0,
    firstBillingDate: today(),
    preTerminationDate: null,
    reference: '',
    notes: ''
});

export const installmentPlanToForm = (plan: CreditCardInstallmentPlan): InstallmentPlanForm => ({
    creditCardId: plan.creditCardId,
    conversionDate: parseApiDate(plan.conversionDate),
    convertedAmount: plan.convertedAmount,
    termMonths: plan.termMonths,
    monthlyAmortization: plan.monthlyAmortization,
    processingFee: plan.processingFee,
    firstBillingDate: parseApiDate(plan.firstBillingDate),
    preTerminationDate: plan.preTerminationDate ? parseApiDate(plan.preTerminationDate) : null,
    reference: plan.reference ?? '',
    notes: plan.notes ?? ''
});

export const installmentPlanToRequest = (form: InstallmentPlanForm): CreditCardInstallmentPlanRequest => ({
    creditCardId: form.creditCardId,
    conversionDate: toApiDate(form.conversionDate),
    convertedAmount: form.convertedAmount,
    termMonths: form.termMonths,
    monthlyAmortization: form.monthlyAmortization,
    processingFee: form.processingFee ?? 0,
    firstBillingDate: toApiDate(form.firstBillingDate),
    preTerminationDate: form.preTerminationDate ? toApiDate(form.preTerminationDate) : null,
    reference: form.reference || null,
    notes: form.notes || null
});

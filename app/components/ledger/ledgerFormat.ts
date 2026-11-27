import { RefinementCtx } from 'zod';
import { FormFieldConfig } from '@/app/components/crud/FormField';
import { FrequencyUnit, LedgerOptions, ScheduledPayment, TransactionType, categoriesFor, paymentMethodsFor } from '@/app/services/ledger.service';

// Recurrence presets map onto the API's unit x interval (Quarterly = Month x 3, Semi-Annually = Month x 6).
export type FrequencyPreset = 'Daily' | 'Weekly' | 'Monthly' | 'Quarterly' | 'SemiAnnually' | 'Annually' | 'Custom';

export const FREQUENCY_PRESETS: { value: FrequencyPreset; label: string; unit?: FrequencyUnit; interval?: number }[] = [
    { value: 'Daily', label: 'Daily', unit: 'Day', interval: 1 },
    { value: 'Weekly', label: 'Weekly', unit: 'Week', interval: 1 },
    { value: 'Monthly', label: 'Monthly', unit: 'Month', interval: 1 },
    { value: 'Quarterly', label: 'Quarterly', unit: 'Month', interval: 3 },
    { value: 'SemiAnnually', label: 'Semi-annually', unit: 'Month', interval: 6 },
    { value: 'Annually', label: 'Annually', unit: 'Year', interval: 1 },
    { value: 'Custom', label: 'Custom interval' }
];

export const FREQUENCY_UNITS: { label: string; value: FrequencyUnit }[] = [
    { label: 'Day(s)', value: 'Day' },
    { label: 'Week(s)', value: 'Week' },
    { label: 'Month(s)', value: 'Month' },
    { label: 'Year(s)', value: 'Year' }
];

export const presetOf = (unit: FrequencyUnit, interval: number): FrequencyPreset => FREQUENCY_PRESETS.find((p) => p.unit === unit && p.interval === interval)?.value ?? 'Custom';

const UNIT_WORDS: Record<FrequencyUnit, [string, string]> = { Day: ['day', 'days'], Week: ['week', 'weeks'], Month: ['month', 'months'], Year: ['year', 'years'] };

// "Monthly", "Quarterly", "Every 2 weeks"
export const frequencyLabel = (schedule: Pick<ScheduledPayment, 'frequencyUnit' | 'frequencyInterval'>) => {
    const preset = presetOf(schedule.frequencyUnit, schedule.frequencyInterval);
    if (preset !== 'Custom') return FREQUENCY_PRESETS.find((p) => p.value === preset)!.label;
    const [one, many] = UNIT_WORDS[schedule.frequencyUnit];
    return schedule.frequencyInterval === 1 ? `Every ${one}` : `Every ${schedule.frequencyInterval} ${many}`;
};

const subcategoriesOf = (options: LedgerOptions, type: TransactionType | null | undefined, categoryId: string | null | undefined) =>
    categoriesFor(options, type).find((c) => c.categoryId === categoryId)?.subcategories ?? [];

// Type and Category side by side, then Subcategory (only for a category that has subcategories) and Payment method.
// Each list shows only what fits the selection above it, and is cleared when that selection changes.
export const typeCategoryFields = (options: LedgerOptions, typeDisabled = false): FormFieldConfig[] => [
    {
        name: 'transactionType',
        label: 'Type',
        type: 'select',
        required: true,
        half: true,
        disabled: typeDisabled,
        options: [
            { label: 'Money In', value: 'Income' },
            { label: 'Money Out', value: 'Expense' }
        ]
    },
    {
        name: 'categoryId',
        label: 'Category',
        type: 'select',
        required: true,
        half: true,
        filter: true,
        placeholder: 'Select a category',
        optionsFor: (v) => categoriesFor(options, v.transactionType).map((c) => ({ label: c.name, value: c.categoryId })),
        resetWhenChanged: ['transactionType']
    },
    {
        name: 'categoryDetailId',
        label: 'Subcategory',
        type: 'select',
        required: true,
        half: true,
        filter: true,
        placeholder: 'Select a subcategory',
        optionsFor: (v) => subcategoriesOf(options, v.transactionType, v.categoryId).map((s) => ({ label: s.name, value: s.id })),
        hidden: (v) => subcategoriesOf(options, v.transactionType, v.categoryId).length === 0,
        hiddenValue: null,
        resetWhenChanged: ['transactionType', 'categoryId']
    },
    {
        name: 'paymentMethodId',
        label: 'Payment method',
        type: 'select',
        required: true,
        half: true,
        placeholder: 'Select a payment method',
        optionsFor: (v) => paymentMethodsFor(options, v.transactionType).map((m) => ({ label: m.name, value: m.id })),
        resetWhenChanged: ['transactionType']
    }
];

// Zod refinement for the fields above: a subcategory is required only when the chosen category has subcategories.
export const refineCategory =
    (options: LedgerOptions) =>
    (form: { transactionType: TransactionType | null; categoryId: string | null; categoryDetailId: string | null }, ctx: RefinementCtx) => {
        if (!form.categoryId) ctx.addIssue({ code: 'custom', path: ['categoryId'], message: 'Category is required' });
        else if (subcategoriesOf(options, form.transactionType, form.categoryId).length > 0 && !form.categoryDetailId)
            ctx.addIssue({ code: 'custom', path: ['categoryDetailId'], message: 'Subcategory is required' });
    };

// "Nov 2026"
export const monthName = (month: number, style: 'short' | 'long' = 'short') => new Date(2000, month - 1, 1).toLocaleDateString('en-US', { month: style });

// Change versus the previous period as a percentage; null when there is nothing to compare against.
export const percentChange = (current: number, previous: number) => (previous === 0 ? null : ((current - previous) / previous) * 100);

// "Food & Dining › Fast Food", or just the category when there is no subcategory.
export const categoryLabel = (category: string, subcategory: string) => (subcategory ? `${category} › ${subcategory}` : category);

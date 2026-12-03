import { RefinementCtx } from 'zod';
import { FormFieldConfig } from '@/app/components/crud/FormField';
import { TreeNode } from 'primereact/treenode';
import { FrequencyUnit, LedgerCategoryOption, LedgerOptions, ScheduledPayment, TransactionType, categoriesFor, paymentMethodsFor } from '@/app/services/ledger.service';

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

// ---------- Category tree ----------

// Every node of the active tree for the type, depth first.
export const flattenCategories = (nodes: LedgerCategoryOption[]): LedgerCategoryOption[] => nodes.flatMap((node) => [node, ...flattenCategories(node.children)]);

export const findCategory = (options: LedgerOptions, type: TransactionType | null | undefined, id: string | null | undefined) =>
    id ? flattenCategories(categoriesFor(options, type)).find((node) => node.id === id) : undefined;

// A transaction needs a category with no (active) subcategories.
export const isSelectableCategory = (options: LedgerOptions, type: TransactionType | null | undefined, id: string | null | undefined) => {
    const node = findCategory(options, type, id);
    return !!node && node.children.length === 0;
};

// TreeSelect nodes. leavesOnly: parents only expand (for a transaction); otherwise any category can be picked (a filter).
export const toTreeNodes = (nodes: LedgerCategoryOption[], leavesOnly = true): TreeNode[] =>
    nodes.map((node) => ({
        key: node.id,
        label: node.name,
        data: { path: node.path },
        selectable: !leavesOnly || node.children.length === 0,
        children: node.children.length ? toTreeNodes(node.children, leavesOnly) : undefined
    }));

// The record's own category stays shown when it is no longer offered (deactivated since): it is added at the top.
export interface CurrentCategory {
    id: string | null | undefined;
    path: string | null | undefined;
    type: TransactionType | null | undefined;
}

const categoryNodesFor = (options: LedgerOptions, type: TransactionType | null | undefined, current?: CurrentCategory) => {
    const nodes = toTreeNodes(categoriesFor(options, type));
    if (current?.id && current.type === type && !findCategory(options, type, current.id))
        return [{ key: current.id, label: `${current.path} (inactive)`, data: { path: `${current.path} (inactive)` }, selectable: true }, ...nodes];
    return nodes;
};

// Type, then Category (one tree: any depth, only a category without subcategories can be chosen) and Payment method.
// Each list shows only what fits the type, and is cleared when the type changes.
export const typeCategoryFields = (options: LedgerOptions, current?: CurrentCategory, typeDisabled = false): FormFieldConfig[] => [
    {
        name: 'transactionType',
        label: 'Type',
        type: 'select',
        required: true,
        span: 'third',
        disabled: typeDisabled,
        options: [
            { label: 'Money In', value: 'Income' },
            { label: 'Money Out', value: 'Expense' }
        ]
    },
    {
        name: 'transactionCategoryId',
        label: 'Category',
        type: 'treeselect',
        required: true,
        span: 'half',
        filter: true,
        placeholder: 'Select a category',
        treeOptionsFor: (v) => categoryNodesFor(options, v.transactionType, current),
        resetWhenChanged: ['transactionType']
    },
    {
        name: 'paymentMethodId',
        label: 'Payment method',
        type: 'select',
        required: true,
        span: 'half',
        placeholder: 'Select a payment method',
        optionsFor: (v) => paymentMethodsFor(options, v.transactionType).map((m) => ({ label: m.name, value: m.id })),
        resetWhenChanged: ['transactionType']
    }
];

// Zod refinement for the category field: required, and a category with subcategories needs one of them chosen.
// The record's own (now inactive) category is still accepted, as the API accepts it.
export const refineCategory =
    (options: LedgerOptions, current?: CurrentCategory) =>
    (form: { transactionType: TransactionType | null; transactionCategoryId: string | null }, ctx: RefinementCtx) => {
        const id = form.transactionCategoryId;
        if (!id) ctx.addIssue({ code: 'custom', path: ['transactionCategoryId'], message: 'Category is required' });
        else if (current?.id === id && !findCategory(options, form.transactionType, id)) return;
        else if (!isSelectableCategory(options, form.transactionType, id)) ctx.addIssue({ code: 'custom', path: ['transactionCategoryId'], message: 'Select a subcategory' });
    };

// "Nov 2026"
export const monthName = (month: number, style: 'short' | 'long' = 'short') => new Date(2000, month - 1, 1).toLocaleDateString('en-US', { month: style });

// Change versus the previous period as a percentage; null when there is nothing to compare against.
export const percentChange = (current: number, previous: number) => (previous === 0 ? null : ((current - previous) / previous) * 100);

// "Food & Dining › Fast Food", or just the category when there is no subcategory.
export const categoryLabel = (category: string, subcategory: string) => (subcategory ? `${category} › ${subcategory}` : category);

// 1st, 2nd, 3rd, 4th ... 31st.
export const ordinal = (n: number) => {
    const tens = n % 100;
    const suffix = tens >= 11 && tens <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
    return `${n}${suffix}`;
};

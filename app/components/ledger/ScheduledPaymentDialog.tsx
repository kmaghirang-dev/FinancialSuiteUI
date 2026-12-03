'use client';
import { useMemo, useState } from 'react';
import { z } from 'zod';
import EntityFormDialog from '@/app/components/crud/EntityFormDialog';
import { FormFieldConfig } from '@/app/components/crud/FormField';
import { parseApiDate, toApiDate, today } from '@/app/components/credit-card/format';
import { FrequencyUnit, LedgerOptions, ScheduledPayment, TransactionType, scheduledPaymentService } from '@/app/services/ledger.service';
import { useToast } from '@/layout/context/toastcontext';
import { CurrentCategory, FREQUENCY_PRESETS, FREQUENCY_UNITS, presetOf, refineCategory, typeCategoryFields } from './ledgerFormat';

// Mirrors ScheduledPaymentFieldsValidator.
const buildSchema = (options: LedgerOptions, current?: CurrentCategory) =>
    z
        .object({
            transactionType: z.enum(['Income', 'Expense'], { required_error: 'Type is required', invalid_type_error: 'Type is required' }),
            transactionCategoryId: z.string().nullable(),
            paymentMethodId: z.string({ invalid_type_error: 'Payment method is required', required_error: 'Payment method is required' }).min(1, 'Payment method is required'),
            name: z.string().trim().min(1, 'Name is required').max(200, 'Name must be at most 200 characters'),
            amount: z.number({ invalid_type_error: 'Amount is required' }).gt(0, 'Amount must be greater than 0').max(999_999_999_999.99, 'Amount is too large'),
            frequency: z.string(),
            customUnit: z.enum(['Day', 'Week', 'Month', 'Year']),
            customInterval: z.number({ invalid_type_error: 'Interval is required' }).int().min(1, 'At least 1').max(1000, 'At most 1000'),
            nextTransactionDate: z.date({ invalid_type_error: 'Next transaction date is required', required_error: 'Next transaction date is required' }),
            endDate: z.date().nullable(),
            remarks: z.string().max(1000, 'Remarks must be at most 1000 characters')
        })
        .superRefine((form, ctx) => {
            refineCategory(options, current)(form, ctx);
            if (form.endDate && form.endDate < form.nextTransactionDate) ctx.addIssue({ code: 'custom', path: ['endDate'], message: 'End date must be on or after the next transaction date' });
        });
type ScheduleForm = z.infer<ReturnType<typeof buildSchema>>;

interface Props {
    visible: boolean;
    options: LedgerOptions;
    // Set to edit an existing recurring payment instead of creating one.
    schedule: ScheduledPayment | null;
    defaultType?: TransactionType;
    onHide: () => void;
    onSaved: () => void;
}

// A next transaction date of today or earlier adds that transaction straight away (and any billing dates after it up
// to today); it is never added twice.
const ScheduledPaymentDialog = ({ visible, options, schedule, defaultType = 'Expense', onHide, onSaved }: Props) => {
    const { showSuccess, showError } = useToast();
    const [saving, setSaving] = useState(false);
    const current = useMemo<CurrentCategory | undefined>(
        () => (schedule ? { id: schedule.transactionCategoryId, path: schedule.categoryPath, type: schedule.transactionType } : undefined),
        [schedule]
    );
    const schema = useMemo(() => buildSchema(options, current), [options, current]);

    // Rows: Type · Name · Amount / Category · Payment method / Frequency · Next date · End date / [Every · Unit] / Remarks.
    const fields = useMemo<FormFieldConfig[]>(() => {
        const [typeField, categoryField, paymentMethodField] = typeCategoryFields(options, current);
        return [
            typeField,
            { name: 'name', label: 'Name', type: 'text', required: true, maxLength: 200, span: 'third', placeholder: 'e.g. Netflix, Salary' },
            { name: 'amount', label: 'Amount (₱)', type: 'decimal', required: true, min: 0, span: 'third' },
            categoryField,
            paymentMethodField,
            { name: 'frequency', label: 'Frequency', type: 'select', required: true, span: 'third', options: FREQUENCY_PRESETS.map((p) => ({ label: p.label, value: p.value })) },
            { name: 'nextTransactionDate', label: 'Next transaction date', type: 'date', required: true, span: 'third' },
            { name: 'endDate', label: 'End date (optional)', type: 'date', span: 'third' },
            { name: 'customInterval', label: 'Every', type: 'integer', required: true, min: 1, max: 1000, span: 'half', hidden: (v) => v.frequency !== 'Custom', hiddenValue: 1 },
            { name: 'customUnit', label: 'Unit', type: 'select', required: true, span: 'half', options: FREQUENCY_UNITS, hidden: (v) => v.frequency !== 'Custom', hiddenValue: 'Month' },
            { name: 'remarks', label: 'Remarks', type: 'textarea', maxLength: 1000, rows: 2 }
        ];
    }, [options, current]);

    const values = useMemo<ScheduleForm>(() => {
        if (schedule)
            return {
                transactionType: schedule.transactionType,
                transactionCategoryId: schedule.transactionCategoryId,
                paymentMethodId: schedule.paymentMethodId,
                name: schedule.name,
                amount: schedule.amount,
                frequency: presetOf(schedule.frequencyUnit, schedule.frequencyInterval),
                customUnit: schedule.frequencyUnit,
                customInterval: schedule.frequencyInterval,
                nextTransactionDate: parseApiDate(schedule.nextGenerationDate ?? schedule.startDate),
                endDate: schedule.endDate ? parseApiDate(schedule.endDate) : null,
                remarks: schedule.remarks ?? ''
            };
        return {
            transactionType: defaultType,
            transactionCategoryId: null,
            paymentMethodId: '',
            name: '',
            amount: null as unknown as number,
            frequency: 'Monthly',
            customUnit: 'Month',
            customInterval: 1,
            nextTransactionDate: today(),
            endDate: null,
            remarks: ''
        };
    }, [schedule, defaultType, visible]); // eslint-disable-line react-hooks/exhaustive-deps

    const save = async (form: ScheduleForm) => {
        setSaving(true);
        try {
            const preset = FREQUENCY_PRESETS.find((p) => p.value === form.frequency);
            const request = {
                transactionType: form.transactionType,
                name: form.name.trim(),
                amount: form.amount,
                transactionCategoryId: form.transactionCategoryId!,
                paymentMethodId: form.paymentMethodId,
                frequencyUnit: (preset?.unit ?? form.customUnit) as FrequencyUnit,
                frequencyInterval: preset?.interval ?? form.customInterval,
                nextTransactionDate: toApiDate(form.nextTransactionDate),
                endDate: form.endDate ? toApiDate(form.endDate) : null,
                remarks: form.remarks || null
            };
            if (schedule) await scheduledPaymentService.update(schedule.scheduledPaymentId, request);
            else await scheduledPaymentService.create({ ...request, isEnabled: true });
            showSuccess(schedule ? 'Saved. Transactions already added keep their details.' : 'Recurring payment added.');
            onSaved();
            onHide();
        } catch (error) {
            showError(error);
        } finally {
            setSaving(false);
        }
    };

    if (!visible) return null;

    return <EntityFormDialog visible={visible} header={schedule ? 'Edit recurring payment' : 'Add recurring payment'} fields={fields} width="64rem" schema={schema} values={values} saving={saving} onHide={onHide} onSubmit={save} />;
};

export default ScheduledPaymentDialog;

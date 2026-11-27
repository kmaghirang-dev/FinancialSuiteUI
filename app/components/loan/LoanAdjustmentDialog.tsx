'use client';
import { useMemo, useState } from 'react';
import { z } from 'zod';
import EntityFormDialog from '@/app/components/crud/EntityFormDialog';
import { FormFieldConfig } from '@/app/components/crud/FormField';
import { parseApiDate, toApiDate, today } from '@/app/components/credit-card/format';
import { AdjustmentType, LoanAdvanceAdjustment, LoanDetail, loanAdvanceAdjustmentService } from '@/app/services/loan.service';
import { useToast } from '@/layout/context/toastcontext';

// Mirrors LoanAdvanceAdjustmentFieldsValidator. The API also rejects a withdrawal larger than the advance on its date.
const schema = z.object({
    type: z.enum(['Withdrawal', 'Deposit'], { required_error: 'Type is required', invalid_type_error: 'Type is required' }),
    adjustmentDate: z.date({ invalid_type_error: 'Date is required', required_error: 'Date is required' }).refine((date) => date <= today(), 'Date cannot be in the future'),
    amount: z.number({ invalid_type_error: 'Amount is required' }).gt(0, 'Amount must be greater than 0').max(999_999_999_999.99, 'Amount is too large'),
    notes: z.string().max(1000, 'Notes must be at most 1000 characters')
});
type AdjustmentForm = z.infer<typeof schema>;

const TYPE_OPTIONS: { label: string; value: AdjustmentType }[] = [
    { label: 'Withdrawal – taken out of the advance', value: 'Withdrawal' },
    { label: 'Deposit – put back, interest or top-up', value: 'Deposit' }
];

const fields: FormFieldConfig[] = [
    { name: 'type', label: 'Type', type: 'select', required: true, options: TYPE_OPTIONS },
    { name: 'adjustmentDate', label: 'Date', type: 'date', required: true, maxDate: today(), half: true },
    { name: 'amount', label: 'Amount (₱)', type: 'decimal', required: true, min: 0, half: true },
    { name: 'notes', label: 'Notes', type: 'textarea', maxLength: 1000, rows: 2, placeholder: 'e.g. Borrowed for car repair' }
];

interface Props {
    visible: boolean;
    loan: LoanDetail;
    // Set to edit; null to record a new one.
    adjustment: LoanAdvanceAdjustment | null;
    // Preselected type for a new record.
    type?: AdjustmentType;
    onHide: () => void;
    onSaved: () => void;
}

// Money taken out of or put back into the loan's advance, outside the monthly payments.
const LoanAdjustmentDialog = ({ visible, loan, adjustment, type = 'Withdrawal', onHide, onSaved }: Props) => {
    const { showSuccess, showError } = useToast();
    const [saving, setSaving] = useState(false);

    const values = useMemo<AdjustmentForm>(
        () =>
            adjustment
                ? { type: adjustment.type, adjustmentDate: parseApiDate(adjustment.adjustmentDate), amount: adjustment.amount, notes: adjustment.notes ?? '' }
                : { type, adjustmentDate: today(), amount: null as unknown as number, notes: '' },
        [adjustment, type, visible] // eslint-disable-line react-hooks/exhaustive-deps
    );

    const save = async (form: AdjustmentForm) => {
        setSaving(true);
        try {
            const request = { type: form.type, adjustmentDate: toApiDate(form.adjustmentDate), amount: form.amount, notes: form.notes || null };
            if (adjustment) await loanAdvanceAdjustmentService.update(adjustment.loanAdvanceAdjustmentId, request);
            else await loanAdvanceAdjustmentService.create({ ...request, loanId: loan.loanId });
            showSuccess(`${form.type === 'Withdrawal' ? 'Withdrawal' : 'Deposit'} ${adjustment ? 'updated' : 'recorded'}. The advance was recalculated.`);
            onSaved();
            onHide();
        } catch (error) {
            showError(error);
        } finally {
            setSaving(false);
        }
    };

    if (!visible) return null;

    return <EntityFormDialog visible={visible} header={adjustment ? 'Edit withdrawal / deposit' : `Withdrawal / deposit · ${loan.name}`} fields={fields} schema={schema} values={values} saving={saving} onHide={onHide} onSubmit={save} />;
};

export default LoanAdjustmentDialog;

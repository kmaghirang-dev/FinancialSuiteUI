'use client';
import { useMemo, useState } from 'react';
import { z } from 'zod';
import EntityFormDialog from '@/app/components/crud/EntityFormDialog';
import { FormFieldConfig } from '@/app/components/crud/FormField';
import { InstallmentAmountScope, ledgerInstallmentService } from '@/app/services/ledger.service';
import { useToast } from '@/layout/context/toastcontext';

const schema = z.object({
    amount: z.number({ invalid_type_error: 'Amount is required', required_error: 'Amount is required' }).gt(0, 'Amount must be greater than 0').max(999_999_999_999.99, 'Amount is too large'),
    scope: z.enum(['ThisMonth', 'ThisAndLater', 'AllMonths']),
    remarks: z.string().max(1000, 'Remarks must be at most 1000 characters')
});
type MonthForm = z.infer<typeof schema>;

export interface InstallmentMonthRef {
    ledgerInstallmentId: string;
    name: string;
    installmentNumber: number;
    termMonths: number;
    amount: number;
    remarks: string;
}

interface Props {
    month: InstallmentMonthRef;
    onHide: () => void;
    onSaved: () => void;
}

// One month of an installment: its amount (for this month, this and later months, or all) and its own remarks.
const InstallmentMonthDialog = ({ month, onHide, onSaved }: Props) => {
    const { showSuccess, showError } = useToast();
    const [busy, setBusy] = useState(false);
    const isLast = month.installmentNumber === month.termMonths;

    const fields = useMemo<FormFieldConfig[]>(
        () => [
            { name: 'amount', label: 'Amount (₱)', type: 'decimal', required: true, min: 0, span: 'half' },
            {
                name: 'scope',
                label: 'Apply the amount to',
                type: 'select',
                span: 'half',
                options: [
                    { label: `Month ${month.installmentNumber} only`, value: 'ThisMonth' },
                    ...(isLast ? [] : [{ label: `Month ${month.installmentNumber} and later`, value: 'ThisAndLater' }]),
                    { label: `All ${month.termMonths} months`, value: 'AllMonths' }
                ]
            },
            { name: 'remarks', label: `Remarks (month ${month.installmentNumber} only)`, type: 'textarea', maxLength: 1000, rows: 2 }
        ],
        [month, isLast]
    );

    const values = useMemo<MonthForm>(() => ({ amount: month.amount, scope: isLast ? 'ThisMonth' : 'ThisAndLater', remarks: month.remarks ?? '' }), [month, isLast]);

    const save = async (form: MonthForm) => {
        setBusy(true);
        try {
            await ledgerInstallmentService.updateMonth(month.ledgerInstallmentId, month.installmentNumber, { amount: form.amount, scope: form.scope as InstallmentAmountScope, remarks: form.remarks || null });
            showSuccess(form.scope === 'ThisMonth' ? `Month ${month.installmentNumber} saved.` : form.scope === 'AllMonths' ? 'Every month updated.' : `Months ${month.installmentNumber}–${month.termMonths} updated.`);
            onSaved();
            onHide();
        } catch (error) {
            showError(error);
        } finally {
            setBusy(false);
        }
    };

    return (
        <EntityFormDialog
            visible
            header={`${month.name} · month ${month.installmentNumber} of ${month.termMonths}`}
            fields={fields}
            width="40rem"
            schema={schema}
            values={values}
            saving={busy}
            onHide={onHide}
            onSubmit={save}
        />
    );
};

export default InstallmentMonthDialog;

'use client';
import { useMemo, useState } from 'react';
import { z } from 'zod';
import EntityFormDialog from '@/app/components/crud/EntityFormDialog';
import { FormFieldConfig } from '@/app/components/crud/FormField';
import { formatDate, formatPeso, parseApiDate, toApiDate, today } from '@/app/components/credit-card/format';
import { LoanDetail, LoanPayment, loanPaymentService } from '@/app/services/loan.service';
import { useToast } from '@/layout/context/toastcontext';

// Mirrors LoanPaymentFieldsValidator; the month must be within the loan's term.
const schema = z.object({
    periodNumber: z.number({ invalid_type_error: 'Month is required', required_error: 'Month is required' }).int().min(1, 'Month is required'),
    paymentDate: z.date({ invalid_type_error: 'Payment date is required', required_error: 'Payment date is required' }).refine((date) => date <= today(), 'Payment date cannot be in the future'),
    amount: z.number({ invalid_type_error: 'Amount is required' }).gt(0, 'Amount must be greater than 0').max(999_999_999_999.99, 'Amount is too large'),
    referenceNumber: z.string().max(100, 'Reference must be at most 100 characters'),
    notes: z.string().max(1000, 'Notes must be at most 1000 characters')
});
type PaymentForm = z.infer<typeof schema>;

interface Props {
    visible: boolean;
    loan: LoanDetail;
    // Set to edit an existing payment instead of recording a new one.
    payment: LoanPayment | null;
    onHide: () => void;
    onSaved: () => void;
}

// The full amount paid is recorded as is: whatever is more than the month still needs becomes advance.
const LoanPaymentDialog = ({ visible, loan, payment, onHide, onSaved }: Props) => {
    const { showSuccess, showError } = useToast();
    const [saving, setSaving] = useState(false);

    const fields = useMemo<FormFieldConfig[]>(() => {
        const options = loan.periods.map((period) => ({
            label: `Month ${period.periodNumber} · due ${formatDate(period.dueDate)} · ${period.stillDue > 0 ? `${formatPeso(period.stillDue)} still due` : 'covered'}`,
            value: period.periodNumber
        }));
        return [
            { name: 'periodNumber', label: 'For month', type: 'select', required: true, options, placeholder: 'Select a month' },
            { name: 'paymentDate', label: 'Payment date', type: 'date', required: true, maxDate: today(), half: true },
            {
                name: 'amount',
                label: 'Amount paid (₱)',
                type: 'decimal',
                required: true,
                min: 0,
                half: true,
                quickValues: [{ label: '1×', value: loan.monthlyAmortization }, { label: '2×', value: loan.monthlyAmortization * 2 }]
            },
            { name: 'referenceNumber', label: 'Reference', type: 'text', maxLength: 100, placeholder: 'Optional, e.g. an OR or confirmation number' },
            { name: 'notes', label: 'Notes', type: 'textarea', maxLength: 1000, rows: 2 }
        ];
    }, [loan]);

    const values = useMemo<PaymentForm>(
        () =>
            payment
                ? { periodNumber: payment.periodNumber, paymentDate: parseApiDate(payment.paymentDate), amount: payment.amount, referenceNumber: payment.referenceNumber ?? '', notes: payment.notes ?? '' }
                : {
                      periodNumber: loan.nextUnpaidPeriod,
                      paymentDate: today(),
                      amount: loan.periods.find((p) => p.periodNumber === loan.nextUnpaidPeriod)?.stillDue || loan.monthlyAmortization,
                      referenceNumber: '',
                      notes: ''
                  },
        [payment, loan, visible] // eslint-disable-line react-hooks/exhaustive-deps
    );

    const save = async (form: PaymentForm) => {
        setSaving(true);
        try {
            const request = { periodNumber: form.periodNumber, paymentDate: toApiDate(form.paymentDate), amount: form.amount, referenceNumber: form.referenceNumber || null, notes: form.notes || null };
            if (payment) await loanPaymentService.update(payment.loanPaymentId, request);
            else await loanPaymentService.create({ ...request, loanId: loan.loanId });
            showSuccess(payment ? 'Payment updated. The loan was recalculated.' : 'Payment recorded.');
            onSaved();
            onHide();
        } catch (error) {
            showError(error);
        } finally {
            setSaving(false);
        }
    };

    if (!visible) return null;

    return <EntityFormDialog visible={visible} header={payment ? 'Edit payment' : `Record payment · ${loan.name}`} fields={fields} schema={schema} values={values} saving={saving} onHide={onHide} onSubmit={save} />;
};

export default LoanPaymentDialog;

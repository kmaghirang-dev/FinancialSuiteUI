'use client';
import { useMemo, useState } from 'react';
import { z } from 'zod';
import EntityFormDialog from '@/app/components/crud/EntityFormDialog';
import { FormFieldConfig } from '@/app/components/crud/FormField';
import { formatPeso, parseApiDate, toApiDate, today } from '@/app/components/credit-card/format';
import { LedgerInstallment, LedgerOptions, ledgerInstallmentService } from '@/app/services/ledger.service';
import { useToast } from '@/layout/context/toastcontext';
import { CurrentCategory, refineCategory, typeCategoryFields } from './ledgerFormat';

const MAX_AMOUNT = 999_999_999_999.99;

// Mirrors CreateLedgerInstallmentCommandValidator / LedgerInstallmentFieldsValidator.
const buildSchema = (options: LedgerOptions, editing: boolean, current?: CurrentCategory) =>
    z
        .object({
            transactionType: z.enum(['Income', 'Expense'], { required_error: 'Type is required', invalid_type_error: 'Type is required' }),
            name: z.string().trim().min(1, 'Name is required').max(200, 'Name must be at most 200 characters'),
            amountMode: z.enum(['Total', 'Monthly']),
            amount: z.number().gt(0, 'Amount must be greater than 0').max(MAX_AMOUNT, 'Amount is too large').nullable(),
            termMonths: z.number({ invalid_type_error: 'Months is required', required_error: 'Months is required' }).int().min(1, 'At least 1 month').max(120, 'At most 120 months'),
            firstDueDate: z.date({ invalid_type_error: 'First due date is required', required_error: 'First due date is required' }),
            transactionCategoryId: z.string().nullable(),
            paymentMethodId: z.string({ invalid_type_error: 'Payment method is required' }).min(1, 'Payment method is required'),
            remarks: z.string().max(1000, 'Remarks must be at most 1000 characters')
        })
        .superRefine(refineCategory(options, current))
        .superRefine((form, ctx) => {
            if (editing) return;
            if (form.amount == null) ctx.addIssue({ code: 'custom', path: ['amount'], message: 'Amount is required' });
            else if (form.amountMode === 'Total' && form.amount < 0.01 * form.termMonths) ctx.addIssue({ code: 'custom', path: ['amount'], message: 'Too small to split over that many months' });
        });
type InstallmentForm = z.infer<ReturnType<typeof buildSchema>>;

// What the months will be, shown under the amount while adding.
const splitHint = (amountMode: string, amount: number | null, months: number | null) => {
    if (!amount || !months || months < 1) return '';
    if (amountMode === 'Monthly') return `${months} × ${formatPeso(amount)} = ${formatPeso(amount * months)}`;
    const each = Math.round((amount / months) * 100) / 100;
    const last = Math.round((amount - each * (months - 1)) * 100) / 100;
    return months === 1 || last === each ? `${months} × ${formatPeso(each)}` : `${months - 1} × ${formatPeso(each)} + last month ${formatPeso(last)}`;
};

interface Props {
    options: LedgerOptions;
    // Set to edit (name, category, payment method, dates, months); amounts are changed per month.
    installment: LedgerInstallment | null;
    onHide: () => void;
    onSaved: () => void;
}

const InstallmentDialog = ({ options, installment, onHide, onSaved }: Props) => {
    const { showSuccess, showError } = useToast();
    const [busy, setBusy] = useState(false);
    const editing = !!installment;
    const current = useMemo<CurrentCategory | undefined>(
        () => (installment ? { id: installment.transactionCategoryId, path: installment.categoryPath, type: installment.transactionType } : undefined),
        [installment]
    );
    const schema = useMemo(() => buildSchema(options, editing, current), [options, editing, current]);

    // Rows: Type · Name · First due date / Amount is the · Amount · Months / Category · Payment method / Remarks.
    const fields = useMemo<FormFieldConfig[]>(() => {
        const [typeField, categoryField, paymentMethodField] = typeCategoryFields(options, current);
        return [
            { ...typeField, span: 'third' },
            { name: 'name', label: 'Name', type: 'text', required: true, maxLength: 200, span: 'third', placeholder: 'e.g. Titan 22 (shoes)' },
            { name: 'firstDueDate', label: 'First due date', type: 'date', required: true, span: 'third' },
            {
                name: 'amountMode',
                label: 'Amount is the',
                type: 'select',
                span: 'third',
                options: [
                    { label: 'Total (split over the months)', value: 'Total' },
                    { label: 'Monthly amount', value: 'Monthly' }
                ],
                hidden: () => editing,
                hiddenValue: 'Monthly'
            },
            { name: 'amount', label: 'Amount (₱)', type: 'decimal', required: true, min: 0, span: 'third', hidden: () => editing, hiddenValue: null },
            { name: 'termMonths', label: 'Months', type: 'integer', required: true, min: 1, max: 120, span: 'third', quickValues: [3, 6, 12, 24].map((v) => ({ label: String(v), value: v })) },
            // Adding: category and payment method share a row. Editing (no amount fields): they sit beside Months.
            { ...categoryField, span: editing ? 'third' : 'half' },
            { ...paymentMethodField, span: editing ? 'third' : 'half' },
            { name: 'remarks', label: 'Remarks', type: 'textarea', maxLength: 1000, rows: 2 }
        ];
    }, [options, current, editing]);

    const values = useMemo<InstallmentForm>(
        () =>
            installment
                ? {
                      transactionType: installment.transactionType,
                      name: installment.name,
                      amountMode: 'Monthly',
                      amount: null,
                      termMonths: installment.termMonths,
                      firstDueDate: parseApiDate(installment.firstDueDate),
                      transactionCategoryId: installment.transactionCategoryId,
                      paymentMethodId: installment.paymentMethodId,
                      remarks: installment.remarks ?? ''
                  }
                : {
                      transactionType: 'Expense',
                      name: '',
                      amountMode: 'Total',
                      amount: null,
                      termMonths: 6,
                      firstDueDate: today(),
                      transactionCategoryId: null,
                      paymentMethodId: '',
                      remarks: ''
                  },
        [installment]
    );

    const save = async (form: InstallmentForm) => {
        setBusy(true);
        try {
            const request = {
                transactionType: form.transactionType,
                name: form.name.trim(),
                transactionCategoryId: form.transactionCategoryId!,
                paymentMethodId: form.paymentMethodId,
                firstDueDate: toApiDate(form.firstDueDate),
                termMonths: form.termMonths,
                remarks: form.remarks || null
            };
            if (installment) {
                await ledgerInstallmentService.update(installment.ledgerInstallmentId, request);
                const change = form.termMonths - installment.termMonths;
                showSuccess(
                    change > 0
                        ? `Installment saved. ${change} month${change === 1 ? '' : 's'} added at ${formatPeso(installment.monthlyAmount)}.`
                        : change < 0
                        ? `Installment saved. The last ${-change} month${change === -1 ? '' : 's'} removed.`
                        : 'Installment saved. Every month was updated.'
                );
            } else {
                await ledgerInstallmentService.create({
                    ...request,
                    totalAmount: form.amountMode === 'Total' ? form.amount : null,
                    monthlyAmount: form.amountMode === 'Monthly' ? form.amount : null
                });
                showSuccess(`Installment added: ${splitHint(form.amountMode, form.amount, form.termMonths)}.`);
            }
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
            header={installment ? 'Edit installment' : 'Add installment'}
            fields={fields}
            width="64rem"
            schema={schema}
            values={values}
            saving={busy}
            onHide={onHide}
            onSubmit={save}
        />
    );
};

export { splitHint };
export default InstallmentDialog;

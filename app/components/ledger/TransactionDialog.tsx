'use client';
import { useMemo, useState } from 'react';
import { z } from 'zod';
import EntityFormDialog from '@/app/components/crud/EntityFormDialog';
import { FormFieldConfig } from '@/app/components/crud/FormField';
import { parseApiDate, toApiDate, today } from '@/app/components/credit-card/format';
import { LedgerOptions, LedgerTransaction, ScheduledPayment, TYPE_LABEL, TransactionType, ledgerService } from '@/app/services/ledger.service';
import { useToast } from '@/layout/context/toastcontext';
import { refineCategory, typeCategoryFields } from './ledgerFormat';

// Mirrors LedgerTransactionFieldsValidator.
const buildSchema = (options: LedgerOptions) =>
    z
        .object({
            transactionType: z.enum(['Income', 'Expense'], { required_error: 'Type is required', invalid_type_error: 'Type is required' }),
            categoryId: z.string().nullable(),
            categoryDetailId: z.string().nullable(),
            paymentMethodId: z.string({ invalid_type_error: 'Payment method is required', required_error: 'Payment method is required' }).min(1, 'Payment method is required'),
            transactionDate: z.date({ invalid_type_error: 'Date is required', required_error: 'Date is required' }),
            amount: z.number({ invalid_type_error: 'Amount is required' }).gt(0, 'Amount must be greater than 0').max(999_999_999_999.99, 'Amount is too large'),
            description: z.string().trim().min(1, 'Description is required').max(200, 'Description must be at most 200 characters'),
            scheduledPaymentId: z.string().nullable(),
            externalReference: z.string().max(100, 'Reference must be at most 100 characters'),
            remarks: z.string().max(1000, 'Remarks must be at most 1000 characters')
        })
        .superRefine(refineCategory(options));
type TransactionForm = z.infer<ReturnType<typeof buildSchema>>;

interface Props {
    visible: boolean;
    options: LedgerOptions;
    schedules: ScheduledPayment[];
    // Set to edit an existing transaction instead of adding a new one.
    transaction: LedgerTransaction | null;
    defaultType?: TransactionType;
    onHide: () => void;
    onSaved: () => void;
}

const TransactionDialog = ({ visible, options, schedules, transaction, defaultType = 'Expense', onHide, onSaved }: Props) => {
    const { showSuccess, showError } = useToast();
    const [saving, setSaving] = useState(false);
    const schema = useMemo(() => buildSchema(options), [options]);

    const fields = useMemo<FormFieldConfig[]>(
        () => [
            ...typeCategoryFields(options),
            { name: 'transactionDate', label: 'Date', type: 'date', required: true, half: true },
            { name: 'amount', label: 'Amount (₱)', type: 'decimal', required: true, min: 0, half: true },
            { name: 'description', label: 'Description', type: 'text', required: true, maxLength: 200, placeholder: 'e.g. SM Supermarket, November salary' },
            {
                name: 'scheduledPaymentId',
                label: 'Recurring payment',
                type: 'select',
                filter: true,
                placeholder: 'None: a one-time transaction',
                optionsFor: (v) => schedules.filter((s) => s.transactionType === v.transactionType).map((s) => ({ label: s.name, value: s.scheduledPaymentId })),
                resetWhenChanged: ['transactionType']
            },
            { name: 'externalReference', label: 'Reference', type: 'text', maxLength: 100, half: true, placeholder: 'Optional; must be unique' },
            { name: 'remarks', label: 'Remarks', type: 'textarea', maxLength: 1000, rows: 2 }
        ],
        [options, schedules]
    );

    const values = useMemo<TransactionForm>(
        () =>
            transaction
                ? {
                      transactionType: transaction.transactionType,
                      categoryId: transaction.categoryId,
                      categoryDetailId: transaction.categoryDetailId,
                      paymentMethodId: transaction.paymentMethodId,
                      transactionDate: parseApiDate(transaction.transactionDate),
                      amount: transaction.amount,
                      description: transaction.description,
                      scheduledPaymentId: transaction.scheduledPaymentId,
                      externalReference: transaction.externalReference ?? '',
                      remarks: transaction.remarks ?? ''
                  }
                : {
                      transactionType: defaultType,
                      categoryId: null,
                      categoryDetailId: null,
                      paymentMethodId: '',
                      transactionDate: today(),
                      amount: null as unknown as number,
                      description: '',
                      scheduledPaymentId: null,
                      externalReference: '',
                      remarks: ''
                  },
        [transaction, defaultType, visible] // eslint-disable-line react-hooks/exhaustive-deps
    );

    const save = async (form: TransactionForm) => {
        setSaving(true);
        try {
            const request = {
                transactionType: form.transactionType,
                transactionDate: toApiDate(form.transactionDate),
                description: form.description.trim(),
                amount: form.amount,
                categoryId: form.categoryId!,
                categoryDetailId: form.categoryDetailId,
                paymentMethodId: form.paymentMethodId,
                scheduledPaymentId: form.scheduledPaymentId,
                externalReference: form.externalReference || null,
                remarks: form.remarks || null
            };
            if (transaction) await ledgerService.update(transaction.ledgerTransactionId, request);
            else await ledgerService.create(request);
            showSuccess(transaction ? 'Transaction updated.' : `${TYPE_LABEL[form.transactionType]} added.`);
            onSaved();
            onHide();
        } catch (error) {
            showError(error);
        } finally {
            setSaving(false);
        }
    };

    if (!visible) return null;

    return (
        <EntityFormDialog
            visible={visible}
            header={transaction ? `Edit ${TYPE_LABEL[transaction.transactionType]}` : `Add ${TYPE_LABEL[defaultType]}`}
            fields={fields}
            schema={schema}
            values={values}
            saving={saving}
            onHide={onHide}
            onSubmit={save}
        />
    );
};

export default TransactionDialog;

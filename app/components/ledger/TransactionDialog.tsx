'use client';
import { useMemo, useState } from 'react';
import { z } from 'zod';
import EntityFormDialog from '@/app/components/crud/EntityFormDialog';
import { FormFieldConfig } from '@/app/components/crud/FormField';
import { parseApiDate, toApiDate, today } from '@/app/components/credit-card/format';
import { LedgerOptions, LedgerTransaction, SavedTransaction, ScheduledPayment, TYPE_LABEL, TransactionType, ledgerService, paymentMethodsFor } from '@/app/services/ledger.service';
import { useToast } from '@/layout/context/toastcontext';
import { CurrentCategory, isSelectableCategory, refineCategory, typeCategoryFields } from './ledgerFormat';

// Mirrors LedgerTransactionFieldsValidator.
const buildSchema = (options: LedgerOptions, current?: CurrentCategory) =>
    z
        .object({
            // Fills the form; sent when adding so the row stays linked to it.
            savedTransactionId: z.string().nullable(),
            transactionType: z.enum(['Income', 'Expense'], { required_error: 'Type is required', invalid_type_error: 'Type is required' }),
            transactionCategoryId: z.string().nullable(),
            paymentMethodId: z.string({ invalid_type_error: 'Payment method is required', required_error: 'Payment method is required' }).min(1, 'Payment method is required'),
            transactionDate: z.date({ invalid_type_error: 'Date is required', required_error: 'Date is required' }),
            amount: z.number({ invalid_type_error: 'Amount is required' }).gt(0, 'Amount must be greater than 0').max(999_999_999_999.99, 'Amount is too large'),
            description: z.string().trim().min(1, 'Description is required').max(200, 'Description must be at most 200 characters'),
            scheduledPaymentId: z.string().nullable(),
            externalReference: z.string().max(100, 'Reference must be at most 100 characters'),
            remarks: z.string().max(1000, 'Remarks must be at most 1000 characters')
        })
        .superRefine(refineCategory(options, current));
type TransactionForm = z.infer<ReturnType<typeof buildSchema>>;

interface Props {
    visible: boolean;
    options: LedgerOptions;
    schedules: ScheduledPayment[];
    // Active saved transactions; offered when adding.
    savedTransactions?: SavedTransaction[];
    // Set to edit an existing transaction instead of adding a new one.
    transaction: LedgerTransaction | null;
    defaultType?: TransactionType;
    // Adding only: start from this saved transaction on this date (e.g. from the pending reminder).
    prefill?: { saved: SavedTransaction; date: Date };
    onHide: () => void;
    onSaved: () => void;
}

// Values a saved transaction fills in. Anything no longer valid for its type (a deactivated category or payment
// method) is left as it is, so the form never holds a value the API would reject.
const fillFromSaved = (options: LedgerOptions, saved: SavedTransaction | undefined, values: Record<string, any>) => {
    if (!saved) return null;
    const type = saved.transactionType;
    const patch: Record<string, unknown> = {
        transactionType: type,
        description: saved.description || saved.name,
        remarks: saved.remarks ?? ''
    };
    if (type !== values.transactionType) {
        patch.transactionCategoryId = null;
        patch.paymentMethodId = '';
        patch.scheduledPaymentId = null;
    }
    if (saved.amount != null) patch.amount = saved.amount;
    if (isSelectableCategory(options, type, saved.transactionCategoryId)) patch.transactionCategoryId = saved.transactionCategoryId;
    if (saved.paymentMethodId && paymentMethodsFor(options, type).some((m) => m.id === saved.paymentMethodId)) patch.paymentMethodId = saved.paymentMethodId;
    return patch;
};

const TransactionDialog = ({ visible, options, schedules, savedTransactions = [], transaction, defaultType = 'Expense', prefill, onHide, onSaved }: Props) => {
    const { showSuccess, showError } = useToast();
    const [saving, setSaving] = useState(false);
    const current = useMemo<CurrentCategory | undefined>(
        () => (transaction ? { id: transaction.transactionCategoryId, path: transaction.categoryPath, type: transaction.transactionType } : undefined),
        [transaction]
    );
    const schema = useMemo(() => buildSchema(options, current), [options, current]);

    // Rows: [Saved transaction] / Type · Date · Amount / Category · Payment method / Description / Recurring · Reference / Remarks.
    const fields = useMemo<FormFieldConfig[]>(() => {
        const [typeField, categoryField, paymentMethodField] = typeCategoryFields(options, current);
        const saved: FormFieldConfig[] =
            transaction || savedTransactions.length === 0
                ? []
                : [
                      {
                          name: 'savedTransactionId',
                          label: 'Saved transaction',
                          type: 'select',
                          filter: true,
                          placeholder: 'Optional: fill the form from a saved transaction',
                          optionsFor: (v) =>
                              savedTransactions
                                  .filter((x) => x.transactionType === v.transactionType)
                                  .map((x) => ({ label: x.amount != null ? `${x.name} · ₱${x.amount.toLocaleString('en-PH', { minimumFractionDigits: 2 })}` : x.name, value: x.savedTransactionId })),
                          fillOnChange: (id, values) => fillFromSaved(options, savedTransactions.find((x) => x.savedTransactionId === id), values)
                      }
                  ];
        return [
            ...saved,
            typeField,
            { name: 'transactionDate', label: 'Date', type: 'date', required: true, span: 'third' },
            { name: 'amount', label: 'Amount (₱)', type: 'decimal', required: true, min: 0, span: 'third' },
            categoryField,
            paymentMethodField,
            { name: 'description', label: 'Description', type: 'text', required: true, maxLength: 200, placeholder: 'e.g. SM Supermarket, November salary' },
            {
                name: 'scheduledPaymentId',
                label: 'Recurring payment',
                type: 'select',
                filter: true,
                span: 'half',
                placeholder: 'None: a one-time transaction',
                optionsFor: (v) => schedules.filter((s) => s.transactionType === v.transactionType).map((s) => ({ label: s.name, value: s.scheduledPaymentId })),
                resetWhenChanged: ['transactionType']
            },
            { name: 'externalReference', label: 'Reference', type: 'text', maxLength: 100, span: 'half', placeholder: 'Optional; must be unique' },
            { name: 'remarks', label: 'Remarks', type: 'textarea', maxLength: 1000, rows: 2 }
        ];
    }, [options, schedules, savedTransactions, transaction, current]);

    const values = useMemo<TransactionForm>(() => {
        const blank: TransactionForm = {
            savedTransactionId: null,
            transactionType: defaultType,
            transactionCategoryId: null,
            paymentMethodId: '',
            transactionDate: today(),
            amount: null as unknown as number,
            description: '',
            scheduledPaymentId: null,
            externalReference: '',
            remarks: ''
        };
        if (!transaction && prefill) {
            const start = { ...blank, transactionType: prefill.saved.transactionType };
            return { ...start, ...fillFromSaved(options, prefill.saved, start), savedTransactionId: prefill.saved.savedTransactionId, transactionDate: prefill.date } as TransactionForm;
        }
        return transaction
            ? {
                  savedTransactionId: null,
                  transactionType: transaction.transactionType,
                  transactionCategoryId: transaction.transactionCategoryId,
                  paymentMethodId: transaction.paymentMethodId,
                  transactionDate: parseApiDate(transaction.transactionDate),
                  amount: transaction.amount,
                  description: transaction.description,
                  scheduledPaymentId: transaction.scheduledPaymentId,
                  externalReference: transaction.externalReference ?? '',
                  remarks: transaction.remarks ?? ''
              }
            : blank;
    }, [transaction, defaultType, prefill, visible]); // eslint-disable-line react-hooks/exhaustive-deps

    const save = async (form: TransactionForm) => {
        setSaving(true);
        try {
            const request = {
                transactionType: form.transactionType,
                transactionDate: toApiDate(form.transactionDate),
                description: form.description.trim(),
                amount: form.amount,
                transactionCategoryId: form.transactionCategoryId!,
                paymentMethodId: form.paymentMethodId,
                scheduledPaymentId: form.scheduledPaymentId,
                ...(transaction ? {} : { savedTransactionId: form.savedTransactionId }),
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
            width="64rem"
            schema={schema}
            values={values}
            saving={saving}
            onHide={onHide}
            onSubmit={save}
        />
    );
};

export default TransactionDialog;

'use client';
import { useMemo, useState } from 'react';
import { z } from 'zod';
import EntityFormDialog from '@/app/components/crud/EntityFormDialog';
import { FormFieldConfig } from '@/app/components/crud/FormField';
import { LedgerOptions, SavedTransaction, TransactionType, savedTransactionService } from '@/app/services/ledger.service';
import { useToast } from '@/layout/context/toastcontext';
import { CurrentCategory, refineCategory, typeCategoryFields } from './ledgerFormat';

// Mirrors SavedTransactionFieldsValidator.
const buildSchema = (options: LedgerOptions, current?: CurrentCategory) =>
    z
        .object({
            transactionType: z.enum(['Income', 'Expense'], { required_error: 'Type is required', invalid_type_error: 'Type is required' }),
            name: z.string().trim().min(1, 'Name is required').max(100, 'Name must be at most 100 characters'),
            amount: z.number().gt(0, 'Amount must be greater than 0').max(999_999_999_999.99, 'Amount is too large').nullable(),
            transactionCategoryId: z.string().nullable(),
            paymentMethodId: z.string().nullable(),
            description: z.string().max(200, 'Description must be at most 200 characters'),
            dueDay: z.number().int().min(1, 'Due day must be 1 to 31').max(31, 'Due day must be 1 to 31').nullable(),
            remarks: z.string().max(1000, 'Remarks must be at most 1000 characters')
        })
        .superRefine(refineCategory(options, current));
type SavedForm = z.infer<ReturnType<typeof buildSchema>>;

interface Props {
    visible: boolean;
    options: LedgerOptions;
    // Set to edit an existing saved transaction instead of adding one.
    saved: SavedTransaction | null;
    defaultType?: TransactionType;
    onHide: () => void;
    onSaved: () => void;
}

const SavedTransactionDialog = ({ visible, options, saved, defaultType = 'Expense', onHide, onSaved }: Props) => {
    const { showSuccess, showError } = useToast();
    const [busy, setBusy] = useState(false);
    const current = useMemo<CurrentCategory | undefined>(() => (saved ? { id: saved.transactionCategoryId, path: saved.categoryPath, type: saved.transactionType } : undefined), [saved]);
    const schema = useMemo(() => buildSchema(options, current), [options, current]);

    // Rows: Type · Name · Amount / Category · Payment method / Description · Due day / Remarks.
    const fields = useMemo<FormFieldConfig[]>(() => {
        const [typeField, categoryField, paymentMethodField] = typeCategoryFields(options, current);
        return [
            typeField,
            { name: 'name', label: 'Name', type: 'text', required: true, maxLength: 100, span: 'third', placeholder: 'e.g. House Rent' },
            { name: 'amount', label: 'Default amount (₱)', type: 'decimal', min: 0, span: 'third', placeholder: 'Leave empty if it varies' },
            categoryField,
            { ...paymentMethodField, required: false, placeholder: 'Optional' },
            { name: 'description', label: 'Description', type: 'text', maxLength: 200, span: 'half', placeholder: 'Optional; the name is used when empty' },
            { name: 'dueDay', label: 'Due day of the month', type: 'integer', min: 1, max: 31, span: 'half', placeholder: 'Optional; shows it as pending until recorded' },
            { name: 'remarks', label: 'Remarks', type: 'textarea', maxLength: 1000, rows: 2 }
        ];
    }, [options, current]);

    const values = useMemo<SavedForm>(
        () =>
            saved
                ? {
                      transactionType: saved.transactionType,
                      name: saved.name,
                      amount: saved.amount,
                      transactionCategoryId: saved.transactionCategoryId,
                      paymentMethodId: saved.paymentMethodId,
                      description: saved.description ?? '',
                      dueDay: saved.dueDay,
                      remarks: saved.remarks ?? ''
                  }
                : {
                      transactionType: defaultType,
                      name: '',
                      amount: null,
                      transactionCategoryId: null,
                      paymentMethodId: null,
                      description: '',
                      dueDay: null,
                      remarks: ''
                  },
        [saved, defaultType, visible] // eslint-disable-line react-hooks/exhaustive-deps
    );

    const save = async (form: SavedForm) => {
        setBusy(true);
        try {
            const request = {
                transactionType: form.transactionType,
                name: form.name.trim(),
                amount: form.amount,
                transactionCategoryId: form.transactionCategoryId!,
                paymentMethodId: form.paymentMethodId || null,
                description: form.description.trim() || null,
                dueDay: form.dueDay,
                remarks: form.remarks || null
            };
            if (saved) await savedTransactionService.update(saved.savedTransactionId, request);
            else await savedTransactionService.create(request);
            showSuccess(saved ? 'Saved transaction updated.' : 'Saved transaction added.');
            onSaved();
            onHide();
        } catch (error) {
            showError(error);
        } finally {
            setBusy(false);
        }
    };

    if (!visible) return null;

    return (
        <EntityFormDialog
            visible={visible}
            header={saved ? 'Edit saved transaction' : 'Add saved transaction'}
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

export default SavedTransactionDialog;

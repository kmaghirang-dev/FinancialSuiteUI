'use client';
import { useEffect, useMemo, useState } from 'react';
import { z } from 'zod';
import CrudPage, { CrudColumn, CrudForm } from '@/app/components/crud/CrudPage';
import { invalidateDropDownOptions } from '@/app/hooks/useDropDownOptions';
import { DROPDOWN_CATEGORIES, DropDownDetail, dropDownCategoryService, dropDownDetailService } from '@/app/services/dropdown.service';

// Mirrors CreateDropDownDetailsCommandValidator / UpdateDropDownDetailsCommandValidator.
const schema = z.object({
    code: z.string().trim().min(1, 'Code is required').max(100, 'Code must be at most 100 characters'),
    displayValue: z.string().trim().min(1, 'Display value is required').max(100, 'Display value must be at most 100 characters'),
    supportsAutoDeduction: z.boolean(),
    forMoneyIn: z.boolean(),
    forMoneyOut: z.boolean()
});
type DetailForm = z.infer<typeof schema>;

const YES_NO = [
    { label: 'Yes', value: true },
    { label: 'No', value: false }
];

const AUTO_DEDUCTION_OPTIONS = [
    { label: 'Yes – apply advance automatically on due dates', value: true },
    { label: 'No – payments are made manually', value: false }
];

// The auto-deduction flag only means something for loan types, and the Money In / Money Out flags only for
// payment methods, so other lists do not show them.
const buildForm = (isLoanType: boolean, isPaymentMethod: boolean): CrudForm<DropDownDetail, DetailForm> => ({
    schema,
    fields: [
        { name: 'code', label: 'Code', type: 'text', required: true, maxLength: 100, half: true },
        { name: 'displayValue', label: 'Display value', type: 'text', required: true, maxLength: 100, half: true },
        ...(isLoanType ? [{ name: 'supportsAutoDeduction', label: 'Auto-deduct advance', type: 'select' as const, required: true, options: AUTO_DEDUCTION_OPTIONS }] : []),
        ...(isPaymentMethod
            ? [
                  { name: 'forMoneyIn', label: 'Used for Money In', type: 'select' as const, required: true, half: true, options: YES_NO },
                  { name: 'forMoneyOut', label: 'Used for Money Out', type: 'select' as const, required: true, half: true, options: YES_NO }
              ]
            : [])
    ],
    defaultValues: { code: '', displayValue: '', supportsAutoDeduction: false, forMoneyIn: true, forMoneyOut: true },
    toFormValues: (detail) => ({ code: detail.code, displayValue: detail.displayValue, supportsAutoDeduction: detail.supportsAutoDeduction ?? false, forMoneyIn: detail.forMoneyIn ?? true, forMoneyOut: detail.forMoneyOut ?? true })
});

const buildColumns = (isLoanType: boolean, isPaymentMethod: boolean): CrudColumn<DropDownDetail>[] => [
    { field: 'code', header: 'Code', sortField: 'Code' },
    { field: 'displayValue', header: 'Display Value', sortField: 'DisplayValue' },
    ...(isLoanType ? [{ field: 'supportsAutoDeduction', header: 'Auto-deduct', body: (row: DropDownDetail) => (row.supportsAutoDeduction ? 'Yes' : 'No') }] : []),
    ...(isPaymentMethod
        ? [
              { field: 'forMoneyIn', header: 'Money In', body: (row: DropDownDetail) => (row.forMoneyIn ? 'Yes' : 'No') },
              { field: 'forMoneyOut', header: 'Money Out', body: (row: DropDownDetail) => (row.forMoneyOut ? 'Yes' : 'No') }
          ]
        : []),
    { field: 'createdBy', header: 'Created By' }
];

const DropDownDetailsPage = ({ params }: { params: { categoryId: string } }) => {
    const { categoryId } = params;
    const service = useMemo(() => dropDownDetailService(categoryId), [categoryId]);
    const [categoryName, setCategoryName] = useState('');

    useEffect(() => {
        dropDownCategoryService
            .getById(categoryId)
            .then((category) => setCategoryName(category.value))
            .catch(() => setCategoryName(''));
    }, [categoryId]);

    const isLoanType = categoryName === DROPDOWN_CATEGORIES.loanType;
    const isPaymentMethod = categoryName === DROPDOWN_CATEGORIES.paymentMethod;
    const form = useMemo(() => buildForm(isLoanType, isPaymentMethod), [isLoanType, isPaymentMethod]);
    const columns = useMemo(() => buildColumns(isLoanType, isPaymentMethod), [isLoanType, isPaymentMethod]);

    return (
        <CrudPage
            title={categoryName ? `${categoryName} values` : 'Dropdown values'}
            description="Values offered by this dropdown list."
            icon="pi pi-sitemap"
            entityName="Value"
            service={service}
            idField="dropDownDetailId"
            nameField="displayValue"
            columns={columns}
            form={form}
            searchable
            onChanged={invalidateDropDownOptions}
            backLink={{ href: '/dropdowns', label: 'Back to dropdown lists' }}
        />
    );
};

export default DropDownDetailsPage;

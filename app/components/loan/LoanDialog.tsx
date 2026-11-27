'use client';
import { useEffect, useMemo, useState } from 'react';
import { Button } from 'primereact/button';
import { Calendar } from 'primereact/calendar';
import { Dialog } from 'primereact/dialog';
import { InputNumber } from 'primereact/inputnumber';
import { InputSwitch } from 'primereact/inputswitch';
import { InputText } from 'primereact/inputtext';
import { InputTextarea } from 'primereact/inputtextarea';
import { SelectButton } from 'primereact/selectbutton';
import { classNames } from 'primereact/utils';
import DropDownDetailSelect from '@/app/components/DropDownDetailSelect';
import { formatDate, formatPeso, parseApiDate, toApiDate, today } from '@/app/components/credit-card/format';
import { DROPDOWN_CATEGORIES } from '@/app/services/dropdown.service';
import { Loan, TermUnit, loanService } from '@/app/services/loan.service';
import { useToast } from '@/layout/context/toastcontext';
import { DurationBadge } from './LoanBadges';
import { dueDate, resolveTerms, termDisplay } from './loanFormat';

type Calculated = 'total' | 'amortization' | 'term';

const CALCULATE_OPTIONS: { label: string; value: Calculated }[] = [
    { label: 'Total amount', value: 'total' },
    { label: 'Monthly amortization', value: 'amortization' },
    { label: 'Term', value: 'term' }
];

const UNIT_OPTIONS: { label: string; value: TermUnit }[] = [
    { label: 'Years', value: 'Years' },
    { label: 'Months', value: 'Months' }
];

interface Form {
    name: string;
    loanTypeId: string | null;
    calculate: Calculated;
    totalAmount: number | null;
    monthlyAmortization: number | null;
    termValue: number | null;
    termUnit: TermUnit;
    startDate: Date | null;
    paymentDueDay: number | null;
    paymentMethod: string;
    notes: string;
    inactive: boolean;
}

const newForm = (): Form => ({
    name: '',
    loanTypeId: null,
    calculate: 'total',
    totalAmount: null,
    monthlyAmortization: null,
    termValue: null,
    termUnit: 'Years',
    startDate: today(),
    paymentDueDay: today().getDate(),
    paymentMethod: '',
    notes: '',
    inactive: false
});

const loanToForm = (loan: Loan): Form => ({
    name: loan.name,
    loanTypeId: loan.loanTypeId,
    calculate: 'total',
    totalAmount: loan.totalAmount,
    monthlyAmortization: loan.monthlyAmortization,
    termValue: loan.termUnit === 'Years' && loan.termMonths % 12 === 0 ? loan.termMonths / 12 : loan.termMonths,
    termUnit: loan.termUnit === 'Years' && loan.termMonths % 12 === 0 ? 'Years' : 'Months',
    startDate: parseApiDate(loan.startDate),
    paymentDueDay: loan.paymentDueDay,
    paymentMethod: loan.paymentMethod,
    notes: loan.notes,
    inactive: loan.status === 'Inactive'
});

interface Props {
    visible: boolean;
    // Set to edit; null to register a new loan.
    loan: Loan | null;
    onHide: () => void;
    onSaved: () => void;
}

// Enter any two of total amount, monthly amortization and term; the third is calculated (principal only, the last
// month absorbs rounding) and shown before saving. The API recalculates it the same way.
const LoanDialog = ({ visible, loan, onHide, onSaved }: Props) => {
    const { showSuccess, showError } = useToast();
    const [form, setForm] = useState<Form>(newForm);
    const [submitted, setSubmitted] = useState(false);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (!visible) return;
        setForm(loan ? loanToForm(loan) : newForm());
        setSubmitted(false);
    }, [visible, loan]);

    const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((current) => ({ ...current, [key]: value }));

    const resolved = useMemo(
        () =>
            resolveTerms(
                form.calculate === 'total' ? null : form.totalAmount,
                form.calculate === 'amortization' ? null : form.monthlyAmortization,
                form.calculate === 'term' ? null : form.termValue,
                form.termUnit
            ),
        [form.calculate, form.totalAmount, form.monthlyAmortization, form.termValue, form.termUnit]
    );
    const terms = typeof resolved === 'string' ? null : resolved;

    const errors = {
        name: !form.name.trim() ? 'Name is required' : form.name.length > 100 ? 'Name must be at most 100 characters' : null,
        loanTypeId: !form.loanTypeId ? 'Loan type is required' : null,
        terms: typeof resolved === 'string' ? resolved : null,
        startDate: !form.startDate ? 'Start date is required' : null,
        paymentDueDay: !form.paymentDueDay || form.paymentDueDay < 1 || form.paymentDueDay > 31 ? 'Due day must be between 1 and 31' : null
    };
    const show = (error: string | null) => (submitted ? error : null);

    const save = async () => {
        setSubmitted(true);
        if (Object.values(errors).some(Boolean)) return;

        setSaving(true);
        try {
            const request = {
                name: form.name.trim(),
                loanTypeId: form.loanTypeId!,
                totalAmount: form.calculate === 'total' ? null : form.totalAmount,
                monthlyAmortization: form.calculate === 'amortization' ? null : form.monthlyAmortization,
                termValue: form.calculate === 'term' ? null : form.termValue,
                termUnit: form.termUnit,
                startDate: toApiDate(form.startDate!),
                paymentDueDay: form.paymentDueDay!,
                paymentMethod: form.paymentMethod.trim() || null,
                notes: form.notes.trim() || null
            };
            if (loan) await loanService.update(loan.loanId, { ...request, status: form.inactive ? 'Inactive' : 'Active' });
            else await loanService.create(request);
            showSuccess(loan ? 'Loan updated. Its payments were re-applied to the new schedule.' : 'Loan registered.');
            onSaved();
            onHide();
        } catch (error) {
            showError(error);
        } finally {
            setSaving(false);
        }
    };

    const footer = (
        <div className="flex justify-content-between">
            <Button label="Cancel" icon="pi pi-times" severity="danger" onClick={onHide} disabled={saving} />
            <Button label="Save" icon="pi pi-check" onClick={save} loading={saving} />
        </div>
    );

    const amountInput = (key: 'totalAmount' | 'monthlyAmortization', calculated: Calculated, label: string) => {
        const isCalculated = form.calculate === calculated;
        const value = isCalculated ? (key === 'totalAmount' ? terms?.totalAmount : terms?.monthlyAmortization) ?? null : form[key];
        return (
            <div className="field col-12 md:col-6">
                <label htmlFor={key}>
                    {label} {isCalculated && <span className="text-xs text-color-secondary">(calculated)</span>}
                </label>
                <InputNumber inputId={key} value={value} onValueChange={(e) => set(key, e.value ?? null)} disabled={isCalculated} mode="currency" currency="PHP" locale="en-PH" min={0} maxFractionDigits={2} placeholder={isCalculated ? 'Calculated' : undefined} />
            </div>
        );
    };

    const termCalculated = form.calculate === 'term';
    const startDate = form.startDate;
    const dueDay = form.paymentDueDay;

    return (
        <Dialog visible={visible} header={loan ? 'Edit loan' : 'Register loan'} modal footer={footer} onHide={onHide} className="p-fluid" style={{ width: '46rem' }} breakpoints={{ '960px': '95vw' }}>
            <div className="formgrid grid pt-2">
                <div className="field col-12 md:col-7">
                    <label htmlFor="loanName">Name *</label>
                    <InputText id="loanName" value={form.name} onChange={(e) => set('name', e.target.value)} maxLength={100} placeholder="e.g. Car Loan" className={classNames({ 'p-invalid': show(errors.name) })} />
                    {show(errors.name) && <small className="p-error">{errors.name}</small>}
                </div>
                <div className="field col-12 md:col-5">
                    <label htmlFor="loanType">Loan type *</label>
                    <DropDownDetailSelect id="loanType" value={form.loanTypeId} onChange={(value) => set('loanTypeId', value)} category={DROPDOWN_CATEGORIES.loanType} invalid={!!show(errors.loanTypeId)} />
                    {show(errors.loanTypeId) && <small className="p-error">{errors.loanTypeId}</small>}
                </div>

                <div className="field col-12">
                    <label>Calculate</label>
                    <SelectButton value={form.calculate} options={CALCULATE_OPTIONS} onChange={(e) => e.value && set('calculate', e.value)} allowEmpty={false} />
                    <small className="text-color-secondary">Enter the other two; the one selected here is calculated.</small>
                </div>

                {amountInput('totalAmount', 'total', 'Total amount')}
                {amountInput('monthlyAmortization', 'amortization', 'Monthly amortization')}

                <div className="field col-12 md:col-6">
                    <label htmlFor="termValue">Term {termCalculated && <span className="text-xs text-color-secondary">(calculated)</span>}</label>
                    <InputNumber
                        inputId="termValue"
                        value={termCalculated ? (terms ? (terms.termUnit === 'Years' ? terms.termMonths / 12 : terms.termMonths) : null) : form.termValue}
                        onValueChange={(e) => set('termValue', e.value ?? null)}
                        disabled={termCalculated}
                        min={1}
                        max={form.termUnit === 'Years' ? 50 : 600}
                        useGrouping={false}
                        suffix={termCalculated && terms ? ` ${terms.termUnit === 'Years' ? 'years' : 'months'}` : undefined}
                        placeholder={termCalculated ? 'Calculated' : undefined}
                    />
                </div>
                <div className="field col-12 md:col-6">
                    <label>Term unit</label>
                    <SelectButton value={form.termUnit} options={UNIT_OPTIONS} onChange={(e) => e.value && set('termUnit', e.value)} allowEmpty={false} />
                </div>

                <div className="col-12 mb-3">
                    {terms ? (
                        <div className="loan-terms-preview">
                            <DurationBadge bracket={terms.termMonths < 12 ? 0 : Math.min(Math.floor(terms.termMonths / 12), 10)} text={termDisplay(terms.termMonths, terms.termUnit)} />
                            <span>
                                <b>{terms.termMonths}</b> months × <b>{formatPeso(terms.monthlyAmortization)}</b>
                                {terms.finalAmortization !== terms.monthlyAmortization && (
                                    <>
                                        {' '}
                                        (last month <b>{formatPeso(terms.finalAmortization)}</b>)
                                    </>
                                )}{' '}
                                = <b>{formatPeso(terms.totalAmount)}</b>
                            </span>
                            {startDate && dueDay && dueDay >= 1 && dueDay <= 31 && (
                                <span className="text-color-secondary">
                                    · {formatDate(toApiDate(dueDate(startDate, dueDay, 1)))} to {formatDate(toApiDate(dueDate(startDate, dueDay, terms.termMonths)))}
                                </span>
                            )}
                        </div>
                    ) : (
                        <small className={classNames({ 'p-error': submitted, 'text-color-secondary': !submitted })}>{errors.terms}</small>
                    )}
                </div>

                <div className="field col-12 md:col-6">
                    <label htmlFor="startDate">Start date *</label>
                    <Calendar inputId="startDate" value={form.startDate} onChange={(e) => set('startDate', (e.value as Date) ?? null)} dateFormat="M d, yy" showIcon className={classNames({ 'p-invalid': show(errors.startDate) })} />
                    <small className="text-color-secondary">Month 1 is due on the first due day on or after this date.</small>
                </div>
                <div className="field col-12 md:col-6">
                    <label htmlFor="dueDay">Payment due day *</label>
                    <InputNumber inputId="dueDay" value={form.paymentDueDay} onValueChange={(e) => set('paymentDueDay', e.value ?? null)} min={1} max={31} useGrouping={false} className={classNames({ 'p-invalid': show(errors.paymentDueDay) })} />
                    {show(errors.paymentDueDay) ? <small className="p-error">{errors.paymentDueDay}</small> : <small className="text-color-secondary">Day 29–31 falls on the last day of shorter months.</small>}
                </div>

                <div className="field col-12">
                    <label htmlFor="paymentMethod">Payment method</label>
                    <InputText id="paymentMethod" value={form.paymentMethod} onChange={(e) => set('paymentMethod', e.target.value)} maxLength={100} placeholder="e.g. Auto-debit from savings, Over the counter" />
                </div>
                <div className="field col-12">
                    <label htmlFor="loanNotes">Notes</label>
                    <InputTextarea id="loanNotes" value={form.notes} onChange={(e) => set('notes', e.target.value)} maxLength={1000} rows={2} autoResize />
                </div>

                {loan && (
                    <div className="field col-12 flex align-items-center gap-2">
                        <InputSwitch inputId="inactive" checked={form.inactive} onChange={(e) => set('inactive', !!e.value)} />
                        <label htmlFor="inactive" className="mb-0">
                            Inactive (stop tracking: advance is no longer applied automatically)
                        </label>
                    </div>
                )}
            </div>
        </Dialog>
    );
};

export default LoanDialog;

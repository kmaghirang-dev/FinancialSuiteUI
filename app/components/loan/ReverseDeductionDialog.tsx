'use client';
import { useEffect, useState } from 'react';
import { Button } from 'primereact/button';
import { Dialog } from 'primereact/dialog';
import { InputTextarea } from 'primereact/inputtextarea';
import { formatDate, formatPeso } from '@/app/components/credit-card/format';
import { LoanAdvanceDeduction, loanAdvanceDeductionService } from '@/app/services/loan.service';
import { useToast } from '@/layout/context/toastcontext';

interface Props {
    deduction: LoanAdvanceDeduction | null;
    onHide: () => void;
    onSaved: () => void;
}

// A reversal keeps the deduction as history and returns its amount to the advance balance.
const ReverseDeductionDialog = ({ deduction, onHide, onSaved }: Props) => {
    const { showSuccess, showError } = useToast();
    const [reason, setReason] = useState('');
    const [saving, setSaving] = useState(false);

    useEffect(() => setReason(''), [deduction]);

    const reverse = async () => {
        if (!deduction) return;
        setSaving(true);
        try {
            await loanAdvanceDeductionService.reverse(deduction.loanAdvanceDeductionId, reason.trim());
            showSuccess(`${formatPeso(deduction.amount)} returned to the advance balance.`);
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
            <Button label="Cancel" icon="pi pi-times" severity="secondary" onClick={onHide} disabled={saving} />
            <Button label="Reverse" icon="pi pi-undo" severity="danger" onClick={reverse} loading={saving} />
        </div>
    );

    return (
        <Dialog visible={!!deduction} header="Reverse advance deduction" modal footer={footer} onHide={onHide} style={{ width: '32rem' }} breakpoints={{ '640px': '95vw' }}>
            {deduction && (
                <div className="flex flex-column gap-3">
                    <p className="m-0">
                        Reverse the <b>{formatPeso(deduction.amount)}</b> of advance used for <b>month {deduction.periodNumber}</b> on {formatDate(deduction.deductionDate)}? The amount goes back to the advance balance and the row
                        is kept as history. Month {deduction.periodNumber} is then not covered from advance automatically again.
                    </p>
                    <div className="p-fluid">
                        <label htmlFor="reversalReason" className="block mb-2">
                            Reason
                        </label>
                        <InputTextarea id="reversalReason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} rows={2} autoResize placeholder="e.g. Paid this month in cash instead" />
                    </div>
                </div>
            )}
        </Dialog>
    );
};

export default ReverseDeductionDialog;

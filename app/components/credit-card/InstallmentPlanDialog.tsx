'use client';
import { useEffect, useMemo, useState } from 'react';
import EntityFormDialog from '@/app/components/crud/EntityFormDialog';
import { CreditCard, creditCardInstallmentPlanService } from '@/app/services/credit-card.service';
import { useToast } from '@/layout/context/toastcontext';
import { InstallmentPlanForm, installmentPlanDefaults, installmentPlanFields, installmentPlanSchema, installmentPlanToForm, installmentPlanToRequest } from './installmentPlanForm';

interface Props {
    visible: boolean;
    cards: CreditCard[];
    creditCardId?: string;
    // Set to edit an existing plan instead of recording a new one.
    planId?: string | null;
    onHide: () => void;
    onSaved: () => void;
}

// Records a balance converted into installments. It is a reclassification of debt: never spending, a payment or a reduction.
const InstallmentPlanDialog = ({ visible, cards, creditCardId, planId, onHide, onSaved }: Props) => {
    const { showSuccess, showError } = useToast();
    const [saving, setSaving] = useState(false);
    const [editValues, setEditValues] = useState<InstallmentPlanForm | null>(null);
    const fields = useMemo(() => installmentPlanFields(cards, !!planId), [cards, planId]);
    const newValues = useMemo(() => installmentPlanDefaults(creditCardId ?? (cards.filter((c) => c.isActive).length === 1 ? cards.find((c) => c.isActive)!.creditCardId : '')), [creditCardId, cards, visible]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        setEditValues(null);
        if (!visible || !planId) return;
        creditCardInstallmentPlanService
            .getById(planId)
            .then((plan) => setEditValues(installmentPlanToForm(plan)))
            .catch((error) => {
                showError(error);
                onHide();
            });
    }, [visible, planId]); // eslint-disable-line react-hooks/exhaustive-deps

    const save = async (form: InstallmentPlanForm) => {
        setSaving(true);
        try {
            if (planId) await creditCardInstallmentPlanService.update(planId, installmentPlanToRequest(form));
            else await creditCardInstallmentPlanService.create(installmentPlanToRequest(form));
            showSuccess(planId ? 'Installment plan updated. Affected periods were recalculated.' : 'Installment conversion recorded.');
            onSaved();
            onHide();
        } catch (error) {
            showError(error);
        } finally {
            setSaving(false);
        }
    };

    const values = planId ? editValues : newValues;
    if (!visible || !values) return null;

    return (
        <EntityFormDialog
            visible={visible}
            header={planId ? 'Edit installment plan' : 'Record installment conversion'}
            fields={fields}
            schema={installmentPlanSchema}
            values={values}
            saving={saving}
            width="44rem"
            onHide={onHide}
            onSubmit={save}
        />
    );
};

export default InstallmentPlanDialog;

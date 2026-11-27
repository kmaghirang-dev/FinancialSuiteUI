'use client';
import { useEffect, useMemo, useState } from 'react';
import EntityFormDialog from '@/app/components/crud/EntityFormDialog';
import { CreditCard, creditCardPaymentService, creditCardService } from '@/app/services/credit-card.service';
import { useToast } from '@/layout/context/toastcontext';
import { PaymentForm, paymentDefaults, paymentFields, paymentSchema, paymentToForm, paymentToRequest, StatementsByCard } from './paymentForm';

interface Props {
    visible: boolean;
    cards: CreditCard[];
    // Preselected card, e.g. when opened from a card's page.
    creditCardId?: string;
    // Set to edit an existing payment instead of recording a new one.
    paymentId?: string | null;
    onHide: () => void;
    onSaved: () => void;
}

// Quick payment entry: card, date and amount are all that is needed. Any past date is accepted, for late entries.
// "Pays for SOA" only labels which bill the payment settles; it never changes the calculations.
const PaymentDialog = ({ visible, cards, creditCardId, paymentId, onHide, onSaved }: Props) => {
    const { showSuccess, showError } = useToast();
    const [saving, setSaving] = useState(false);
    const [editValues, setEditValues] = useState<PaymentForm | null>(null);
    const [statementsByCard, setStatementsByCard] = useState<StatementsByCard>({});
    // Archived cards stay selectable when editing, so a payment on one can still be changed.
    const fields = useMemo(() => paymentFields(cards, !!paymentId, statementsByCard), [cards, paymentId, statementsByCard]);
    // A single active card is preselected.
    const newValues = useMemo(() => paymentDefaults(creditCardId ?? (cards.filter((c) => c.isActive).length === 1 ? cards.find((c) => c.isActive)!.creditCardId : '')), [creditCardId, cards, visible]); // eslint-disable-line react-hooks/exhaustive-deps

    // Statements for the "Pays for SOA" list: the preselected card's, or every active card's.
    const loadStatements = (cardId?: string) =>
        creditCardService
            .getOverview({ creditCardId: cardId })
            .then((overview) => setStatementsByCard((current) => ({ ...current, ...Object.fromEntries(overview.cards.map((card) => [card.creditCardId, [...card.periods].reverse()])) })))
            .catch(showError);

    useEffect(() => {
        setEditValues(null);
        if (!visible) return;
        if (!paymentId) {
            loadStatements(creditCardId);
            return;
        }
        creditCardPaymentService
            .getById(paymentId)
            .then((payment) => {
                // Load the statements before the form shows, so the picked SOA is listed.
                loadStatements(payment.creditCardId).finally(() => setEditValues(paymentToForm(payment)));
            })
            .catch((error) => {
                showError(error);
                onHide();
            });
    }, [visible, paymentId]); // eslint-disable-line react-hooks/exhaustive-deps

    const save = async (form: PaymentForm) => {
        setSaving(true);
        try {
            if (paymentId) await creditCardPaymentService.update(paymentId, paymentToRequest(form));
            else await creditCardPaymentService.create(paymentToRequest(form));
            showSuccess(paymentId ? 'Payment updated. Its statement period was recalculated.' : 'Payment recorded.');
            onSaved();
            onHide();
        } catch (error) {
            showError(error);
        } finally {
            setSaving(false);
        }
    };

    const values = paymentId ? editValues : newValues;
    if (!visible || !values) return null;

    return <EntityFormDialog visible={visible} header={paymentId ? 'Edit payment' : 'Record payment'} fields={fields} schema={paymentSchema} values={values} saving={saving} onHide={onHide} onSubmit={save} />;
};

export default PaymentDialog;

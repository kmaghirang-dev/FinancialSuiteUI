'use client';
import { useMemo, useState } from 'react';
import { z } from 'zod';
import { TreeNode } from 'primereact/treenode';
import EntityFormDialog from '@/app/components/crud/EntityFormDialog';
import { FormFieldConfig } from '@/app/components/crud/FormField';
import { LedgerCategoryNode, TYPE_LABEL, TransactionType, ledgerCategoryService } from '@/app/services/ledger.service';
import { useToast } from '@/layout/context/toastcontext';

const TOP_LEVEL = '__top__';

const schema = z.object({
    name: z.string().trim().min(1, 'Name is required').max(100, 'Name must be at most 100 characters'),
    parentId: z.string({ invalid_type_error: 'Choose where it goes', required_error: 'Choose where it goes' }).min(1, 'Choose where it goes')
});
type CategoryForm = z.infer<typeof schema>;

// Possible parents: every category of the type except the one being edited and everything below it.
const parentNodes = (nodes: LedgerCategoryNode[], excludeId: string | undefined): TreeNode[] =>
    nodes
        .filter((node) => node.id !== excludeId)
        .map((node) => ({
            key: node.id,
            label: node.isActive ? node.name : `${node.name} (inactive)`,
            data: { path: node.path },
            children: node.children.length ? parentNodes(node.children, excludeId) : undefined
        }));

interface Props {
    type: TransactionType;
    tree: LedgerCategoryNode[];
    // Editing (rename / move) when set; otherwise adding under parentId (null = top level).
    category: LedgerCategoryNode | null;
    parentId: string | null;
    onHide: () => void;
    onSaved: () => void;
}

const LedgerCategoryDialog = ({ type, tree, category, parentId, onHide, onSaved }: Props) => {
    const { showSuccess, showError } = useToast();
    const [saving, setSaving] = useState(false);

    const fields = useMemo<FormFieldConfig[]>(
        () => [
            { name: 'name', label: 'Name', type: 'text', required: true, maxLength: 100, span: 'half', placeholder: 'e.g. House Rent' },
            {
                name: 'parentId',
                label: 'Under',
                type: 'treeselect',
                required: true,
                span: 'half',
                filter: true,
                treeOptionsFor: () => [{ key: TOP_LEVEL, label: `${TYPE_LABEL[type]} (top level)`, data: { path: `${TYPE_LABEL[type]} (top level)` } }, ...parentNodes(tree, category?.id)]
            }
        ],
        [type, tree, category]
    );

    const values = useMemo<CategoryForm>(() => ({ name: category?.name ?? '', parentId: (category ? category.parentId : parentId) ?? TOP_LEVEL }), [category, parentId]);

    const save = async (form: CategoryForm) => {
        setSaving(true);
        try {
            const parent = form.parentId === TOP_LEVEL ? null : form.parentId;
            if (category) await ledgerCategoryService.update(category.id, { name: form.name.trim(), parentId: parent });
            else await ledgerCategoryService.create({ transactionType: type, parentId: parent, name: form.name.trim() });
            showSuccess(category ? 'Category saved. Transactions keep it under its new name and place.' : 'Category added.');
            onSaved();
            onHide();
        } catch (error) {
            showError(error);
        } finally {
            setSaving(false);
        }
    };

    return (
        <EntityFormDialog
            visible
            header={category ? 'Edit category' : parentId ? 'Add subcategory' : `Add ${TYPE_LABEL[type]} category`}
            fields={fields}
            width="48rem"
            schema={schema}
            values={values}
            saving={saving}
            onHide={onHide}
            onSubmit={save}
        />
    );
};

export default LedgerCategoryDialog;

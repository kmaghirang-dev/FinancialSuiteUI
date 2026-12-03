'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Button } from 'primereact/button';
import { Column } from 'primereact/column';
import { InputSwitch } from 'primereact/inputswitch';
import { SelectButton } from 'primereact/selectbutton';
import { Tag } from 'primereact/tag';
import { TreeTable, TreeTableExpandedKeysType } from 'primereact/treetable';
import { TreeNode } from 'primereact/treenode';
import ConfirmDialog from '@/app/components/ConfirmDialog';
import PageHeader from '@/app/components/PageHeader';
import LedgerCategoryDialog from '@/app/components/ledger/LedgerCategoryDialog';
import { LedgerCategoryNode, LedgerCategoryTree, TYPE_LABEL, TransactionType, ledgerCategoryService } from '@/app/services/ledger.service';
import { useToast } from '@/layout/context/toastcontext';

const TYPES: { label: string; value: TransactionType }[] = [
    { label: 'Money Out', value: 'Expense' },
    { label: 'Money In', value: 'Income' }
];

const toTreeNodes = (nodes: LedgerCategoryNode[]): TreeNode[] => nodes.map((node) => ({ key: node.id, data: node, children: node.children.length ? toTreeNodes(node.children) : undefined }));

const allKeys = (nodes: LedgerCategoryNode[]): TreeTableExpandedKeysType =>
    nodes.reduce<TreeTableExpandedKeysType>((keys, node) => (node.children.length ? { ...keys, [node.id]: true, ...allKeys(node.children) } : keys), {});

// Money In / Money Out categories, nested to any depth. A transaction uses a category without subcategories; reports
// add everything up to the top-level category. Categories in use are deactivated rather than deleted.
const CategoriesPage = () => {
    const { showSuccess, showError } = useToast();
    const [tree, setTree] = useState<LedgerCategoryTree | null>(null);
    const [type, setType] = useState<TransactionType>('Expense');
    const [expandedKeys, setExpandedKeys] = useState<TreeTableExpandedKeysType>({});
    const [dialog, setDialog] = useState<{ category: LedgerCategoryNode | null; parentId: string | null } | null>(null);
    const [deleting, setDeleting] = useState<LedgerCategoryNode | null>(null);
    const [busyId, setBusyId] = useState<string | null>(null);

    const load = useCallback(() => {
        ledgerCategoryService
            .getTree()
            .then((t) => {
                setTree(t);
                setExpandedKeys((keys) => (Object.keys(keys).length ? keys : { ...allKeys(t.expenseCategories), ...allKeys(t.incomeCategories) }));
            })
            .catch(showError);
    }, [showError]);

    useEffect(load, [load]);

    const nodes = useMemo(() => (tree ? (type === 'Income' ? tree.incomeCategories : tree.expenseCategories) : []), [tree, type]);

    const setActive = async (node: LedgerCategoryNode, isActive: boolean) => {
        setBusyId(node.id);
        try {
            await ledgerCategoryService.setActive(node.id, isActive);
            showSuccess(isActive ? `${node.name} is offered again.` : `${node.name} and its subcategories are no longer offered. Existing records keep it.`);
            load();
        } catch (error) {
            showError(error);
        } finally {
            setBusyId(null);
        }
    };

    const remove = async () => {
        if (!deleting) return;
        setBusyId(deleting.id);
        try {
            await ledgerCategoryService.delete(deleting.id);
            showSuccess(`${deleting.name} deleted.`);
            setDeleting(null);
            load();
        } catch (error) {
            showError(error);
        } finally {
            setBusyId(null);
        }
    };

    const nameCell = (node: TreeNode) => {
        const category = node.data as LedgerCategoryNode;
        return (
            <span className={category.isActive ? undefined : 'text-color-secondary'}>
                {category.name}
                {!category.isActive && <Tag value="Inactive" severity="warning" rounded className="ml-2" />}
            </span>
        );
    };

    const usageCell = (node: TreeNode) => {
        const count = (node.data as LedgerCategoryNode).usageCount;
        return count ? `${count} record${count === 1 ? '' : 's'}` : <span className="text-color-secondary">Not used</span>;
    };

    const actionsCell = (node: TreeNode) => {
        const category = node.data as LedgerCategoryNode;
        const canDelete = category.children.length === 0 && category.usageCount === 0;
        return (
            <div className="flex gap-1 justify-content-end align-items-center">
                <InputSwitch checked={category.isActive} disabled={busyId === category.id} onChange={(e) => setActive(category, !!e.value)} aria-label={`${category.name}: ${category.isActive ? 'active' : 'inactive'}`} />
                <Button icon="pi pi-plus" rounded text aria-label={`Add a subcategory under ${category.name}`} tooltip="Add subcategory" tooltipOptions={{ position: 'top' }} onClick={() => setDialog({ category: null, parentId: category.id })} />
                <Button icon="pi pi-pencil" rounded text aria-label={`Edit ${category.name}`} tooltip="Rename or move" tooltipOptions={{ position: 'top' }} onClick={() => setDialog({ category, parentId: category.parentId })} />
                <Button
                    icon="pi pi-trash"
                    rounded
                    text
                    severity="danger"
                    aria-label={`Delete ${category.name}`}
                    disabled={!canDelete}
                    tooltip={canDelete ? 'Delete' : 'In use or has subcategories: deactivate it instead'}
                    tooltipOptions={{ position: 'top', showOnDisabled: true }}
                    onClick={() => setDeleting(category)}
                />
            </div>
        );
    };

    return (
        <>
            <PageHeader
                title="Categories"
                description="Money In and Money Out categories, with subcategories as deep as you need. Reports add everything up to the top-level category."
                icon="pi pi-sitemap"
                actions={<Button label={`Add ${TYPE_LABEL[type]} category`} icon="pi pi-plus" disabled={!tree} onClick={() => setDialog({ category: null, parentId: null })} />}
            />

            <div className="card">
                <div className="flex flex-wrap align-items-center justify-content-between gap-3 mb-3">
                    <SelectButton value={type} options={TYPES} onChange={(e) => e.value && setType(e.value)} aria-label="Type" />
                    <div className="flex gap-2">
                        <Button label="Expand all" icon="pi pi-plus" size="small" text onClick={() => setExpandedKeys(allKeys(nodes))} />
                        <Button label="Collapse all" icon="pi pi-minus" size="small" text onClick={() => setExpandedKeys({})} />
                    </div>
                </div>

                <TreeTable value={toTreeNodes(nodes)} expandedKeys={expandedKeys} onToggle={(e) => setExpandedKeys(e.value)} loading={!tree} scrollable emptyMessage="No categories yet." className="ledger-category-tree">
                    <Column header="Category" body={nameCell} expander />
                    <Column header="Used by" body={usageCell} style={{ width: '9rem' }} className="white-space-nowrap" />
                    <Column header="Actions" alignHeader="right" body={actionsCell} style={{ width: '13rem' }} className="white-space-nowrap" />
                </TreeTable>
            </div>

            {dialog && (
                <LedgerCategoryDialog
                    type={type}
                    tree={nodes}
                    category={dialog.category}
                    parentId={dialog.parentId}
                    onHide={() => setDialog(null)}
                    onSaved={() => {
                        // Show where it went: a new subcategory's parent opens.
                        const parentId = dialog.parentId;
                        if (parentId) setExpandedKeys((keys) => ({ ...keys, [parentId]: true }));
                        load();
                    }}
                />
            )}

            <ConfirmDialog
                visible={!!deleting}
                header="Delete category"
                message={deleting && <>Delete <b>{deleting.path}</b>? It is not used by any record.</>}
                loading={!!deleting && busyId === deleting.id}
                onConfirm={remove}
                onHide={() => setDeleting(null)}
            />
        </>
    );
};

export default CategoriesPage;

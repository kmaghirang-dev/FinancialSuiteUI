import { useEffect, useRef } from 'react';
import { FieldValues, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { ZodType } from 'zod';
import { Button } from 'primereact/button';
import { Dialog } from 'primereact/dialog';
import FormField, { FormFieldConfig } from './FormField';

interface Props<TForm extends FieldValues> {
    visible: boolean;
    header: string;
    fields: FormFieldConfig[];
    schema: ZodType<TForm>;
    values: TForm;
    saving: boolean;
    // Dialog width on wide screens; below 1280px a wide dialog takes 95vw.
    width?: string;
    onHide: () => void;
    onSubmit: (values: TForm) => void;
}

const FORM_ID = 'entity-form';

// For each field with resetWhenChanged: the current values of the fields it depends on.
const dependencyKeys = (fields: FormFieldConfig[], values: Record<string, any>) =>
    Object.fromEntries(fields.filter((field) => field.resetWhenChanged?.length).map((field) => [field.name, JSON.stringify(field.resetWhenChanged!.map((name) => values[name] ?? null))]));

const EntityFormDialog = <TForm extends FieldValues>({ visible, header, fields, schema, values, saving, width, onHide, onSubmit }: Props<TForm>) => {
    const {
        control,
        handleSubmit,
        reset,
        watch,
        setValue,
        getValues,
        formState: { errors }
    } = useForm<TForm>({ resolver: zodResolver(schema), defaultValues: values as any });

    const previousDependencies = useRef<Record<string, string>>(dependencyKeys(fields, values as Record<string, any>));

    useEffect(() => {
        if (!visible) return;
        // Loading a record is not a user change, so it must not clear the dependent fields.
        previousDependencies.current = dependencyKeys(fields, values as Record<string, any>);
        reset(values);
    }, [visible, values, reset]); // eslint-disable-line react-hooks/exhaustive-deps

    const current = watch();

    // A dependent field (e.g. a subcategory) is cleared when the field it depends on changes.
    const dependencies = dependencyKeys(fields, current);
    const dependenciesKey = JSON.stringify(dependencies);
    useEffect(() => {
        const previous = previousDependencies.current;
        previousDependencies.current = dependencies;
        Object.entries(dependencies).forEach(([name, key]) => {
            if (previous[name] !== undefined && previous[name] !== key) setValue(name as any, null as any);
        });
    }, [dependenciesKey]); // eslint-disable-line react-hooks/exhaustive-deps
    const shownFields = fields.filter((field) => !field.hidden?.(current));
    const hiddenKey = fields
        .filter((field) => !shownFields.includes(field))
        .map((field) => field.name)
        .join(',');

    // A field that becomes hidden takes its hiddenValue, so validation and the saved record never see a stale value.
    useEffect(() => {
        const hidden = hiddenKey.split(',');
        fields.forEach((field) => {
            if (field.hiddenValue !== undefined && hidden.includes(field.name)) setValue(field.name as any, field.hiddenValue as any);
        });
    }, [hiddenKey, fields, setValue]);

    const autoFillKey = fields
        .filter((field) => field.autoFillWhen?.(current))
        .map((field) => field.name)
        .join(',');
    const previousAutoFillKey = useRef(autoFillKey);

    // Fills only when the condition turns true, so opening a saved record never overwrites its values.
    useEffect(() => {
        const previous = previousAutoFillKey.current.split(',');
        const active = autoFillKey.split(',');
        previousAutoFillKey.current = autoFillKey;
        fields.forEach((field) => {
            if (field.autoFillValue !== undefined && active.includes(field.name) && !previous.includes(field.name)) setValue(field.name as any, field.autoFillValue as any, { shouldValidate: true });
        });
    }, [autoFillKey, fields, setValue]);

    // A field with fillOnChange (e.g. "Saved transaction") fills other fields in one reset, and the dependency tracking
    // is moved to the filled values first, so a filled category is not cleared as a "changed type" dependent.
    const fill = (field: FormFieldConfig, value: any) => {
        const current = { ...(getValues() as Record<string, any>), [field.name]: value };
        const patch = field.fillOnChange?.(value, current);
        if (!patch) return;
        const merged = { ...current, ...patch };
        previousDependencies.current = dependencyKeys(fields, merged);
        reset(merged as any, { keepDefaultValues: true });
    };

    const footer = (
        <div className="flex justify-content-between">
            <Button label="Cancel" icon="pi pi-times" severity="danger" onClick={onHide} disabled={saving} />
            <Button label="Save" icon="pi pi-check" type="submit" form={FORM_ID} loading={saving} />
        </div>
    );

    return (
        <Dialog visible={visible} header={header} modal footer={footer} onHide={onHide} className="p-fluid" style={{ width: width ?? '40rem' }} breakpoints={width ? { '1280px': '95vw' } : { '640px': '95vw' }}>
            <form id={FORM_ID} onSubmit={handleSubmit(onSubmit)} className="formgrid grid pt-2">
                {shownFields.map((field) => (
                    <FormField key={field.name} config={field} control={control} errors={errors} values={current} onFill={fill} />
                ))}
            </form>
        </Dialog>
    );
};

export default EntityFormDialog;

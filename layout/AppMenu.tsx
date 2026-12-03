import React from 'react';
import AppMenuitem from './AppMenuitem';
import { AppMenuItem } from '@/types';

// One section per FinancialSuite API module.
const model: AppMenuItem[] = [
    {
        label: 'Home',
        items: [{ label: 'Dashboard', icon: 'pi pi-fw pi-home', to: '/' }]
    },
    {
        // Every report in one place, whichever module it reads from.
        label: 'Reports',
        items: [
            { label: 'Ledger Reports', icon: 'pi pi-fw pi-chart-bar', to: '/ledger/reports' },
            { label: 'Credit Card Overview', icon: 'pi pi-fw pi-chart-pie', to: '/credit-card-overview' },
            { label: 'Credit Card Monthly Analysis', icon: 'pi pi-fw pi-chart-line', to: '/credit-card-analysis' }
        ]
    },
    {
        label: 'Personal Ledger',
        items: [
            { label: 'Money In', icon: 'pi pi-fw pi-arrow-down-left', to: '/ledger/money-in' },
            { label: 'Money Out', icon: 'pi pi-fw pi-arrow-up-right', to: '/ledger/money-out' },
            { label: 'Recurring', icon: 'pi pi-fw pi-sync', to: '/ledger/recurring' },
            { label: 'Installments', icon: 'pi pi-fw pi-calendar-plus', to: '/ledger/installments' },
            { label: 'Saved Transactions', icon: 'pi pi-fw pi-bookmark', to: '/ledger/saved-transactions' }
        ]
    },
    {
        label: 'Credit Card Tracker',
        items: [
            // Each card's page holds its statement history and payments.
            { label: 'My Credit Cards', icon: 'pi pi-fw pi-credit-card', to: '/credit-cards' }
        ]
    },
    {
        label: 'Loan Tracker',
        // Each loan's page holds its monthly breakdown, payments and advance usage.
        items: [{ label: 'My Loans', icon: 'pi pi-fw pi-building', to: '/loans' }]
    },
    {
        label: 'Administration',
        items: [
            { label: 'Categories', icon: 'pi pi-fw pi-sitemap', to: '/ledger/categories' },
            { label: 'Dropdown Lists', icon: 'pi pi-fw pi-list', to: '/dropdowns' },
            { label: 'User Roles', icon: 'pi pi-fw pi-users', to: '/user-roles' }
        ]
    },
    {
        label: 'Account',
        items: [{ label: 'My Profile', icon: 'pi pi-fw pi-id-card', to: '/profile' }]
    }
];

const AppMenu = () => (
    <ul className="layout-menu">
        {model.map((item, i) => (
            <AppMenuitem item={item} root={true} index={i} key={item.label} />
        ))}
    </ul>
);

export default AppMenu;

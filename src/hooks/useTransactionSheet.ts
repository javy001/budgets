import React from 'react';
import type { Transaction } from '../types';

// Lets any page (and the "+" button) open the add/edit transaction sheet owned by AppLayout.
// Pass a transaction to edit it, nothing to add a new one.
export const TransactionSheetContext = React.createContext<(tx?: Transaction) => void>(() => {});

export const useOpenTransactionSheet = () => React.useContext(TransactionSheetContext);

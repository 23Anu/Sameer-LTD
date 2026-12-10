'use client';

import React, { createContext, useContext } from 'react';
import { SessionUser } from '@/lib/api';

export interface BranchItem {
  id: string;
  name: string;
  city: string;
  address: string;
}

interface AdminContextValue {
  user: SessionUser | null;
  branches: BranchItem[];
  selectedBranchId: string;
  setSelectedBranchId: (id: string) => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
}

const AdminContext = createContext<AdminContextValue>({
  user: null,
  branches: [],
  selectedBranchId: '',
  setSelectedBranchId: () => undefined,
  searchQuery: '',
  setSearchQuery: () => undefined,
});

export function AdminContextProvider({
  value,
  children,
}: {
  value: AdminContextValue;
  children: React.ReactNode;
}) {
  return <AdminContext.Provider value={value}>{children}</AdminContext.Provider>;
}

export function useAdminContext() {
  return useContext(AdminContext);
}

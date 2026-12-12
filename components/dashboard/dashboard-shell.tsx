'use client'

import type { ReactNode } from 'react'
import { usePathname } from 'next/navigation'
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar'
import DashboardSidebar from '@/components/dashboard/sidebar'

export function DashboardShell({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const isInterviewRoom = pathname === '/dashboard/interview'

  if (isInterviewRoom) {
    return <div className="min-h-screen w-full bg-page">{children}</div>
  }

  return (
    <SidebarProvider>
      <DashboardSidebar />
      <SidebarInset>{children}</SidebarInset>
    </SidebarProvider>
  )
}

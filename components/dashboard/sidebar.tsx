'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { UserAvatar, useClerk, useUser } from '@clerk/nextjs'
import { AnimatePresence, LayoutGroup, motion, MotionConfig } from 'motion/react'
import {
  IconChartBar,
  IconFileText,
  IconLayoutDashboard,
  IconLogout,
  IconMessageQuestion,
  IconMicrophone,
  IconTimeline,
  IconUserCircle,
} from '@tabler/icons-react'
import Logo from '@/components/logo'
import { useResumeStore } from '@/store/resume-store'
import { useUserStore } from '@/store/user-store'
import { InlineIcon } from '@/components/ui/inline-icon'
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarSeparator,
  useSidebar,
} from '@/components/ui/sidebar'

const sections = [
  { id: 'overview', label: 'Overview', icon: IconLayoutDashboard, color: 'var(--brand-primary)' },
  { id: 'practice', label: 'Practice interview', icon: IconMicrophone, color: 'var(--accent-violet)' },
  { id: 'resumes', label: 'My resumes', icon: IconFileText, color: 'var(--brand-primary)' },
  { id: 'interviews', label: 'My interviews', icon: IconTimeline, color: 'var(--status-info)' },
  { id: 'progress', label: 'Progress', icon: IconChartBar, color: 'var(--status-success)' },
  { id: 'transcriptions', label: 'Transcriptions', icon: IconMessageQuestion, color: 'var(--status-warning)' },
]

export default function DashboardSidebar() {
  const pathname = usePathname()
  const { isMobile, openMobile, setOpenMobile, state, toggleSidebar } = useSidebar()
  const { user, isLoaded } = useUser()
  const { signOut } = useClerk()
  const dbUser = useUserStore((s) => s.user)
  const clearUser = useUserStore((s) => s.clearUser)
  const clearResumes = useResumeStore((s) => s.clearResumes)
  const expanded = isMobile ? openMobile : state === 'expanded'
  const activeSection = pathname === '/dashboard'
    ? 'overview'
    : pathname.split('/').pop() || 'overview'
  const initials = `${user?.firstName?.[0] ?? ''}${user?.lastName?.[0] ?? ''}`
    || user?.primaryEmailAddress?.emailAddress?.[0]?.toUpperCase()
    || 'A'

  return (
    <MotionConfig reducedMotion="user">
      <LayoutGroup id="dashboard-sidebar">
      <Sidebar collapsible="icon">
        <SidebarHeader className="overflow-hidden">
          <button
            type="button"
            aria-label={expanded ? 'Collapse sidebar' : 'Expand sidebar'}
            aria-expanded={expanded}
            title={expanded ? 'Collapse sidebar' : 'Expand sidebar'}
            onClick={toggleSidebar}
            className="flex h-12 w-full min-w-0 items-center gap-3 overflow-hidden rounded-xl px-2 text-left transition-colors hover:bg-sidebar-accent focus-visible:outline-2 focus-visible:outline-focus group-data-[collapsible=icon]:mx-auto group-data-[collapsible=icon]:h-8 group-data-[collapsible=icon]:w-8 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:gap-0 group-data-[collapsible=icon]:px-0"
          >
            <motion.span
              animate={{ scale: expanded ? 1 : 0.94 }}
              transition={{ type: 'spring', stiffness: 420, damping: 30 }}
              className="shrink-0"
            >
              <Logo showName={false} markClassName="size-8" />
            </motion.span>
            <AnimatePresence initial={false}>
              {expanded && (
                <motion.span
                  key="ace-wordmark"
                  initial={{ opacity: 0, width: 0, x: -6 }}
                  animate={{ opacity: 1, width: 'auto', x: 0 }}
                  exit={{ opacity: 0, width: 0, x: -6 }}
                  transition={{ duration: 0.18, ease: 'easeOut' }}
                  className="overflow-hidden whitespace-nowrap font-display text-lg font-semibold"
                >
                  Ace
                </motion.span>
              )}
            </AnimatePresence>
          </button>
        </SidebarHeader>

        <SidebarContent className="[scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <SidebarGroup>
            <SidebarGroupLabel>Workspace</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {sections.map((section, index) => {
                  const Icon = section.icon
                  const href = section.id === 'overview'
                    ? '/dashboard'
                    : `/dashboard/${section.id}`

                  return (
                    <SidebarMenuItem key={section.id}>
                      <motion.div
                        initial={{ opacity: 0, x: -6 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: index * 0.035, duration: 0.2, ease: 'easeOut' }}
                      >
                        <SidebarMenuButton
                          render={
                            <Link
                              href={href}
                              aria-label={section.label}
                              onClick={() => setOpenMobile(false)}
                            />
                          }
                          isActive={activeSection === section.id}
                          tooltip={section.label}
                          size="lg"
                          className={`relative data-active:bg-transparent group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:gap-0 group-data-[collapsible=icon]:px-0 ${
                            activeSection === section.id ? 'text-white hover:text-white' : ''
                          }`}
                        >
                          {activeSection === section.id && (
                            <motion.span
                              layoutId="dashboard-sidebar-active"
                              aria-hidden="true"
                              transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                              className="absolute inset-0 rounded-xl border border-[color:color-mix(in_oklab,var(--brand-primary)_78%,black)] bg-[linear-gradient(to_bottom,color-mix(in_oklab,var(--brand-primary)_86%,white),var(--brand-primary))] shadow-[inset_0_0_0_1.5px_var(--effect-white-24),inset_0_3px_0_var(--effect-white-10)]"
                            />
                          )}
                          <span aria-hidden="true" className="relative">
                            <InlineIcon color={section.color} className="mx-0 size-6 rounded-lg">
                              <Icon />
                            </InlineIcon>
                          </span>
                          <AnimatePresence initial={false}>
                            {expanded && (
                              <motion.span
                                key={`${section.id}-label`}
                                initial={{ opacity: 0, width: 0 }}
                                animate={{ opacity: 1, width: 'auto' }}
                                exit={{ opacity: 0, width: 0 }}
                                transition={{
                                  duration: 0.16,
                                  delay: expanded ? index * 0.025 : (sections.length - index - 1) * 0.02,
                                  ease: 'easeOut',
                                }}
                                className="relative overflow-hidden whitespace-nowrap"
                              >
                                {section.label}
                              </motion.span>
                            )}
                          </AnimatePresence>
                        </SidebarMenuButton>
                      </motion.div>
                    </SidebarMenuItem>
                  )
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>

        <SidebarFooter>
          <SidebarSeparator />
          <SidebarMenu>
            {dbUser && (
              <SidebarMenuItem className="mb-1.5 group-data-[collapsible=icon]:hidden">
                <div className="rounded-xl border border-sidebar-border bg-white px-3 py-2.5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-medium text-neutral-600">
                      Credits remaining
                    </span>
                    <span className="rounded-md bg-brand/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-brand">
                      {dbUser.plan}
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-baseline justify-between gap-2">
                    <span className="font-display text-base font-semibold tabular-nums text-neutral-900">
                      {dbUser.creditsBalance}
                    </span>
                    <span className="font-mono text-[11px] tabular-nums text-neutral-500">
                      of {dbUser.creditsBalance + dbUser.totalCreditsUsed}
                    </span>
                  </div>
                  <div
                    role="progressbar"
                    aria-valuenow={dbUser.creditsBalance}
                    aria-valuemin={0}
                    aria-valuemax={Math.max(1, dbUser.creditsBalance + dbUser.totalCreditsUsed)}
                    aria-label="Remaining credits"
                    className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-neutral-100"
                  >
                    <div
                      className="h-full rounded-full bg-brand transition-[width] duration-300 ease-out"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.round(
                            (dbUser.creditsBalance /
                              Math.max(1, dbUser.creditsBalance + dbUser.totalCreditsUsed)) *
                              100,
                          ),
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              </SidebarMenuItem>
            )}
            <SidebarMenuItem>
              <SidebarMenuButton
                render={
                  <Link
                    href="/dashboard/profile"
                    aria-label="Account profile"
                    onClick={() => setOpenMobile(false)}
                  />
                }
                isActive={activeSection === 'profile'}
                tooltip="Account"
                size="lg"
                className="relative border border-brand/20 bg-brand/10 hover:bg-brand/15 data-active:bg-transparent group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:gap-0 group-data-[collapsible=icon]:px-0"
              >
                {activeSection === 'profile' && (
                  <motion.span
                    layoutId="dashboard-sidebar-active"
                    aria-hidden="true"
                    transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                    className="absolute inset-0 rounded-xl border border-[color:color-mix(in_oklab,var(--brand-primary)_78%,black)] bg-[linear-gradient(to_bottom,color-mix(in_oklab,var(--brand-primary)_86%,white),var(--brand-primary))] shadow-[inset_0_0_0_1.5px_var(--effect-white-24),inset_0_3px_0_var(--effect-white-10)]"
                  />
                )}
                <span
                  aria-hidden="true"
                  className="relative flex shrink-0 items-center justify-center"
                >
                  <UserAvatar
                    rounded
                    fallback={
                      <span className="flex size-8 items-center justify-center rounded-full bg-brand text-[10px] font-semibold text-white">
                        {isLoaded ? initials : <IconUserCircle className="size-4" />}
                      </span>
                    }
                  />
                </span>
                <div className="relative min-w-0 group-data-[collapsible=icon]:hidden">
                  <p className="truncate text-sm font-medium text-sidebar-foreground">
                    Account
                  </p>
                  <p className="truncate text-xs text-sidebar-foreground/65">
                    {isLoaded
                      ? user?.fullName || dbUser?.name || user?.primaryEmailAddress?.emailAddress || dbUser?.email || 'Profile settings'
                      : dbUser?.name || dbUser?.email || 'Profile settings'}
                  </p>
                </div>
              </SidebarMenuButton>
            </SidebarMenuItem>
            <SidebarMenuItem>
              <SidebarMenuButton
                type="button"
                tooltip="Log out"
                size="sm"
                onClick={() => {
                  setOpenMobile(false)
                  clearUser()
                  clearResumes()
                  void signOut({ redirectUrl: '/login' })
                }}
                className="text-neutral-600 hover:text-neutral-900"
              >
                <IconLogout aria-hidden="true" className="size-4 shrink-0" />
                <span className="truncate font-mono text-xs group-data-[collapsible=icon]:hidden">
                  Log out
                </span>
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
      </Sidebar>
      </LayoutGroup>
    </MotionConfig>
  )
}

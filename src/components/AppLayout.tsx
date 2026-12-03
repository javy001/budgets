import React from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router';
import {
  ArrowLeftRight,
  ChartLine,
  ChevronRight,
  Ellipsis,
  LayoutDashboard,
  LogOut,
  Monitor,
  Moon,
  PieChart,
  Plus,
  Sun,
  Tag,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from '@/components/ui/drawer';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { authClient } from '@/lib/auth';
import { useTheme, type ThemePreference } from '@/lib/theme';
import { cn } from '@/lib/utils';
import { TransactionSheetContext } from '../hooks/useTransactionSheet';
import type { Transaction } from '../types';
import { useMonthSwipe } from '../hooks/useMonthSwipe';
import { CategoryForm } from './CategoryForm';
import { MonthSwitcher } from './MonthSwitcher';
import { ResponsiveDialog } from './ResponsiveDialog';
import { TransactionSheet } from './TransactionSheet';

interface Section {
  to: string;
  label: string;
  icon: LucideIcon;
  // Shows the month switcher in the header
  monthly: boolean;
}

const sections: Section[] = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, monthly: true },
  { to: '/budget', label: 'Budget', icon: PieChart, monthly: true },
  { to: '/transactions', label: 'Transactions', icon: ArrowLeftRight, monthly: true },
  { to: '/trends', label: 'Trends', icon: ChartLine, monthly: false },
  { to: '/categories', label: 'Categories', icon: Tag, monthly: false },
];

// On phones, the first three are tabs; the rest live under "More"
const tabSections = sections.slice(0, 3);
const moreSections = sections.slice(3);

const themeOptions: { value: ThemePreference; label: string; icon: LucideIcon }[] = [
  { value: 'system', label: 'System', icon: Monitor },
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
];

function ThemeSwitch({ className }: { className?: string }) {
  const { preference, setTheme } = useTheme();
  return (
    <ToggleGroup
      type="single"
      value={preference}
      onValueChange={(v) => v && setTheme(v as ThemePreference)}
      aria-label="Theme"
      className={cn('grid w-full grid-cols-3 rounded-lg bg-muted p-1', className)}
    >
      {themeOptions.map(({ value, label, icon: Icon }) => (
        <ToggleGroupItem
          key={value}
          value={value}
          className="h-10 gap-1.5 rounded-md! text-sm text-muted-foreground data-[state=on]:bg-card data-[state=on]:text-foreground data-[state=on]:shadow-sm md:h-7 md:text-xs"
        >
          <Icon className="size-4 md:size-3.5" />
          {label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

// Links keep ?month and ?group so switching sections stays on the month being
// viewed; page-only filters like ?category stay behind
function useSectionLink() {
  const { search } = useLocation();
  const current = new URLSearchParams(search);
  const kept = new URLSearchParams();
  for (const key of ['month', 'group']) {
    const value = current.get(key);
    if (value) kept.set(key, value);
  }
  const keptSearch = kept.size ? `?${kept}` : '';
  return (to: string) => ({ pathname: to, search: keptSearch });
}

function Sidebar() {
  const link = useSectionLink();
  return (
    <aside className="hidden h-dvh w-60 shrink-0 flex-col border-r bg-sidebar md:flex">
      <div className="flex h-16 items-center gap-2.5 px-5">
        <span className="inline-flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <Wallet className="size-[18px]" />
        </span>
        <span className="text-base font-semibold">Budget</span>
      </div>
      <nav aria-label="Sections" className="flex flex-col gap-0.5 px-3 py-2">
        {sections.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={link(to)}
            end={to === '/'}
            className={({ isActive }) =>
              cn(
                'flex h-10 items-center gap-3 rounded-lg px-3 text-sm text-muted-foreground transition-colors outline-none hover:bg-accent hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50',
                isActive && 'bg-accent font-medium text-foreground',
              )
            }
          >
            <Icon className="size-4" />
            {label}
          </NavLink>
        ))}
      </nav>
      <div className="mt-auto flex flex-col gap-2 border-t p-3">
        <ThemeSwitch />
        <Button
          variant="ghost"
          className="justify-start text-muted-foreground"
          onClick={() => authClient.signOut()}
        >
          <LogOut />
          Sign out
        </Button>
      </div>
    </aside>
  );
}

function TabBar({ onAdd, onMore }: { onAdd: () => void; onMore: () => void }) {
  const link = useSectionLink();
  const { pathname } = useLocation();
  const moreActive = moreSections.some((s) => pathname.startsWith(s.to));
  const tabClass = (active: boolean) =>
    cn(
      'flex h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium text-muted-foreground outline-none transition-colors active:text-foreground focus-visible:text-foreground',
      active && 'text-foreground',
    );

  const tab = ({ to, label, icon: Icon }: Section) => (
    <NavLink key={to} to={link(to)} end={to === '/'} className={({ isActive }) => tabClass(isActive)}>
      {({ isActive }) => (
        <>
          <Icon className="size-[22px]" strokeWidth={isActive ? 2.25 : 1.75} />
          {label}
        </>
      )}
    </NavLink>
  );

  return (
    <nav
      aria-label="Sections"
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-card/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-lg md:hidden"
    >
      <div className="mx-auto flex max-w-lg items-center px-2">
        {tab(tabSections[0])}
        {tab(tabSections[1])}
        <div className="flex flex-1 justify-center">
          <button
            type="button"
            aria-label="Add a transaction or category"
            aria-haspopup="dialog"
            onClick={onAdd}
            className="-mt-5 inline-flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg ring-4 ring-background outline-none transition-transform active:scale-95 focus-visible:ring-ring"
          >
            <Plus className="size-7" />
          </button>
        </div>
        {tab(tabSections[2])}
        <button type="button" onClick={onMore} className={tabClass(moreActive)}>
          <Ellipsis className="size-[22px]" strokeWidth={moreActive ? 2.25 : 1.75} />
          More
        </button>
      </div>
    </nav>
  );
}

type AddChoice = 'transaction' | 'category';

const addChoices: { value: AddChoice; label: string; hint: string; icon: LucideIcon }[] = [
  { value: 'transaction', label: 'Transaction', hint: 'Income or spending', icon: ArrowLeftRight },
  { value: 'category', label: 'Category', hint: 'A new spending or income category', icon: Tag },
];

// What the phone's "+" opens: a choice between adding a transaction or a category
function AddSheet({
  open,
  onOpenChange,
  onPick,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onPick: (choice: AddChoice) => void;
}) {
  // The chosen sheet opens once this one has slid away, so two sheets never
  // fight over focus and scroll locking. The timer covers a missed animation end.
  const picked = React.useRef<AddChoice | null>(null);
  const finish = () => {
    const choice = picked.current;
    picked.current = null;
    if (choice) onPick(choice);
  };
  const pick = (choice: AddChoice) => {
    picked.current = choice;
    onOpenChange(false);
    window.setTimeout(finish, 600);
  };
  return (
    <Drawer open={open} onOpenChange={onOpenChange} onAnimationEnd={(o) => !o && finish()}>
      <DrawerContent aria-describedby={undefined}>
        <DrawerHeader className="pb-2 text-left">
          <DrawerTitle>Add</DrawerTitle>
        </DrawerHeader>
        <div className="px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div className="overflow-hidden rounded-xl border">
            {addChoices.map(({ value, label, hint, icon: Icon }) => (
              <button
                key={value}
                type="button"
                onClick={() => pick(value)}
                className="flex min-h-16 w-full items-center gap-3 border-b px-4 py-2 text-left last:border-b-0 active:bg-accent"
              >
                <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted">
                  <Icon className="size-5" />
                </span>
                <span className="flex flex-col">
                  <span className="text-base font-medium">{label}</span>
                  <span className="text-[13px] text-muted-foreground">{hint}</span>
                </span>
                <ChevronRight className="ml-auto size-4 text-muted-foreground" />
              </button>
            ))}
          </div>
        </div>
      </DrawerContent>
    </Drawer>
  );
}

function MoreSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const navigate = useNavigate();
  const link = useSectionLink();
  const go = (to: string) => {
    onOpenChange(false);
    navigate(link(to));
  };
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent aria-describedby={undefined}>
        <DrawerHeader className="sr-only">
          <DrawerTitle>More</DrawerTitle>
        </DrawerHeader>
        <div className="flex flex-col gap-4 px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div className="overflow-hidden rounded-xl border">
            {moreSections.map(({ to, label, icon: Icon }) => (
              <button
                key={to}
                type="button"
                onClick={() => go(to)}
                className="flex h-14 w-full items-center gap-3 border-b px-4 text-left text-base last:border-b-0 active:bg-accent"
              >
                <Icon className="size-5 text-muted-foreground" />
                {label}
                <ChevronRight className="ml-auto size-4 text-muted-foreground" />
              </button>
            ))}
          </div>
          <div className="flex flex-col gap-2">
            <span className="px-1 text-sm font-medium text-muted-foreground">Appearance</span>
            <ThemeSwitch />
          </div>
          <Button
            variant="outline"
            className="text-destructive"
            onClick={() => authClient.signOut()}
          >
            <LogOut />
            Sign out
          </Button>
        </div>
      </DrawerContent>
    </Drawer>
  );
}

export function AppLayout() {
  const { pathname } = useLocation();
  const section = sections.find((s) => (s.to === '/' ? pathname === '/' : pathname.startsWith(s.to)));
  const swipe = useMonthSwipe();
  const [sheet, setSheet] = React.useState<{ open: boolean; tx?: Transaction }>({ open: false });
  const [moreOpen, setMoreOpen] = React.useState(false);
  const [addOpen, setAddOpen] = React.useState(false);
  const [newCategoryOpen, setNewCategoryOpen] = React.useState(false);

  const openSheet = React.useCallback((tx?: Transaction) => setSheet({ open: true, tx }), []);
  const scrollRef = React.useRef<HTMLDivElement>(null);

  // Each section starts at the top, like switching screens in a native app
  React.useEffect(() => {
    scrollRef.current?.scrollTo(0, 0);
  }, [pathname]);

  return (
    <TransactionSheetContext.Provider value={openSheet}>
      {/* The page itself never scrolls; this column does. On an iPhone home-screen app,
          fixed elements drift with document scrolling, so the tab bar would scroll away. */}
      <div className="flex h-dvh overflow-hidden">
        <Sidebar />
        <div ref={scrollRef} className="flex min-w-0 flex-1 flex-col overflow-y-auto overscroll-y-none">
          <header className="sticky top-0 z-30 border-b bg-background/85 pt-[env(safe-area-inset-top)] backdrop-blur-lg">
            <div className="mx-auto flex h-14 w-full max-w-6xl items-center gap-2 px-4 md:h-16 md:px-8">
              <h1 className="m-0 truncate text-lg font-semibold tracking-tight md:text-2xl">
                {section?.label ?? 'Budget'}
              </h1>
              <div className="ml-auto flex items-center gap-2">
                {section?.monthly && <MonthSwitcher />}
                <Button className="max-md:hidden" onClick={() => openSheet()}>
                  <Plus />
                  Add transaction
                </Button>
              </div>
            </div>
          </header>
          <main
            {...(section?.monthly ? swipe : {})}
            className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 pt-4 pb-[calc(6rem+env(safe-area-inset-bottom))] md:gap-6 md:px-8 md:py-8"
          >
            <Outlet />
          </main>
        </div>
      </div>
      <TabBar onAdd={() => setAddOpen(true)} onMore={() => setMoreOpen(true)} />
      <AddSheet
        open={addOpen}
        onOpenChange={setAddOpen}
        onPick={(choice) => (choice === 'transaction' ? openSheet() : setNewCategoryOpen(true))}
      />
      <ResponsiveDialog open={newCategoryOpen} onOpenChange={setNewCategoryOpen} title="New category">
        {newCategoryOpen && <CategoryForm category={null} onDone={() => setNewCategoryOpen(false)} />}
      </ResponsiveDialog>
      <MoreSheet open={moreOpen} onOpenChange={setMoreOpen} />
      <TransactionSheet
        open={sheet.open}
        transaction={sheet.tx}
        onClose={() => setSheet((s) => ({ ...s, open: false }))}
      />
    </TransactionSheetContext.Provider>
  );
}

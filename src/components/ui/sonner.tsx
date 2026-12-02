import { Toaster as Sonner, type ToasterProps } from 'sonner';

// Toasts sit above the bottom tab bar on phones
export function Toaster(props: ToasterProps) {
  return (
    <Sonner
      className="toaster group"
      position="bottom-center"
      offset={{ bottom: 24 }}
      mobileOffset={{ bottom: 'calc(88px + env(safe-area-inset-bottom))' }}
      toastOptions={{
        classNames: {
          toast: 'bg-popover! text-popover-foreground! border-border! shadow-lg!',
          actionButton: 'bg-primary! text-primary-foreground!',
        },
      }}
      {...props}
    />
  );
}
